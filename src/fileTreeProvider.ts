import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { ProjectManager } from './projectManager';

const EXCLUDED_DIRS = new Set([
  'node_modules', '.git', '__pycache__', '.next', 'dist', 'out',
  '.vscode', 'build', 'target', 'vendor', '.cache'
]);

const FILE_ICONS: Record<string, string> = {
  '.ts': 'symbol-interface',
  '.tsx': 'symbol-interface',
  '.js': 'symbol-method',
  '.jsx': 'symbol-method',
  '.json': 'symbol-object',
  '.md': 'markdown',
  '.html': 'code',
  '.css': 'symbol-color',
  '.scss': 'symbol-color',
  '.py': 'symbol-method',
  '.rs': 'symbol-struct',
  '.go': 'symbol-method',
  '.java': 'symbol-class',
  '.cs': 'symbol-class',
  '.toml': 'settings-gear',
  '.yaml': 'settings-gear',
  '.yml': 'settings-gear',
  '.xml': 'code',
  '.sh': 'terminal',
  '.bash': 'terminal',
};

export class FileItem extends vscode.TreeItem {
  constructor(
    public readonly filePath: string,
    public readonly isDirectory: boolean
  ) {
    super(path.basename(filePath), isDirectory
      ? vscode.TreeItemCollapsibleState.Collapsed
      : vscode.TreeItemCollapsibleState.None
    );

    this.resourceUri = vscode.Uri.file(filePath);

    if (isDirectory) {
      this.iconPath = vscode.ThemeIcon.Folder;
    } else {
      const ext = path.extname(filePath).toLowerCase();
      this.iconPath = FILE_ICONS[ext]
        ? new vscode.ThemeIcon(FILE_ICONS[ext])
        : vscode.ThemeIcon.File;
    }

    if (!isDirectory) {
      this.command = {
        command: 'projectHub.openFile',
        title: 'Open File',
        arguments: [filePath]
      };
    }

    this.contextValue = isDirectory ? 'folder' : 'file';
  }
}

export class FileTreeProvider implements vscode.TreeDataProvider<FileItem>, vscode.TreeDragAndDropController<FileItem> {
  dropMimeTypes = ['text/uri-list'];
  dragMimeTypes = ['text/uri-list'];

  private _onDidChangeTreeData = new vscode.EventEmitter<FileItem | undefined | null | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private treeView: vscode.TreeView<FileItem> | undefined;
  private parentNodeMap = new Map<string, FileItem>();

  constructor(private projectManager: ProjectManager) {
    projectManager.onDidChangeProjects(() => {
      this.refresh();
    });
  }

  setTreeView(treeView: vscode.TreeView<FileItem>): void {
    this.treeView = treeView;
  }

  refresh(): void {
    this.parentNodeMap.clear();
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: FileItem): vscode.TreeItem {
    if (element.isDirectory) {
      this.parentNodeMap.set(element.filePath, element);
    }
    return element;
  }

  getParent(element: FileItem): FileItem | undefined {
    const project = this.projectManager.getCurrentProject();
    if (!project) {
      return undefined;
    }

    const parentPath = path.dirname(element.filePath);

    if (parentPath === project.path) {
      return undefined;
    }

    if (!parentPath.startsWith(project.path)) {
      return undefined;
    }

    const cached = this.parentNodeMap.get(parentPath);
    if (cached) {
      return cached;
    }

    return new FileItem(parentPath, true);
  }

  async reveal(filePath: string): Promise<void> {
    if (!this.treeView) {
      return;
    }

    const project = this.projectManager.getCurrentProject();
    if (!project) {
      return;
    }

    if (!filePath.startsWith(project.path)) {
      return;
    }

    const targetItem = new FileItem(filePath, false);

    try {
      await this.treeView.reveal(targetItem, { select: true, focus: false, expand: true });
    } catch (e) {
      // Silently fail
    }
  }

  getChildren(element?: FileItem): FileItem[] {
    const project = this.projectManager.getCurrentProject();
    if (!project) {
      return [];
    }

    const dirPath = element ? element.filePath : project.path;

    try {
      const entries = fs.readdirSync(dirPath, { withFileTypes: true });
      const dirs: FileItem[] = [];
      const files: FileItem[] = [];

      for (const entry of entries) {
        if (entry.name.startsWith('.') || EXCLUDED_DIRS.has(entry.name)) {
          continue;
        }

        const fullPath = path.join(dirPath, entry.name);

        if (entry.isDirectory()) {
          dirs.push(new FileItem(fullPath, true));
        } else {
          files.push(new FileItem(fullPath, false));
        }
      }

      dirs.sort((a, b) => a.label!.toString().localeCompare(b.label!.toString()));
      files.sort((a, b) => a.label!.toString().localeCompare(b.label!.toString()));

      return [...dirs, ...files];
    } catch {
      return [];
    }
  }

  async handleDrop(target: FileItem | undefined, sources: vscode.DataTransfer): Promise<void> {}

  async handleDrag(source: FileItem[], treeDataTransfer: vscode.DataTransfer): Promise<void> {
    if (source.length !== 1 || source[0].isDirectory) {
      return;
    }

    const uri = vscode.Uri.file(source[0].filePath);
    treeDataTransfer.set('text/uri-list', new vscode.DataTransferItem(uri.toString()));
  }
}
