import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

const STORAGE_KEY = 'claudeFileContext.projects';
const CURRENT_PROJECT_KEY = 'claudeFileContext.currentProject';
const MAX_PROJECTS = 10;

const EXCLUDED_DIRS = new Set([
  'node_modules', '.git', '__pycache__', '.next', 'dist', 'out',
  '.vscode', 'build', 'target', 'vendor', '.cache'
]);

export interface Project {
  name: string;
  path: string;
}

export class ProjectManager {
  private projects: Project[] = [];
  private currentProject: Project | undefined;
  private _onDidChangeProjects = new vscode.EventEmitter<void>();
  readonly onDidChangeProjects = this._onDidChangeProjects.event;

  constructor(private context: vscode.ExtensionContext) {
    this.loadFromStorage();
  }

  getProjects(): Project[] {
    return this.projects;
  }

  getCurrentProject(): Project | undefined {
    return this.currentProject;
  }

  async selectProject(): Promise<void> {
    if (this.projects.length === 0) {
      await this.addProject();
      return;
    }

    const items = this.projects.map(p => ({
      label: p.name,
      description: p.path,
      project: p
    }));

    const selected = await vscode.window.showQuickPick(items, {
      placeHolder: 'Select a project'
    });

    if (selected) {
      this.currentProject = selected.project;
      this.saveToStorage();
      this._onDidChangeProjects.fire();
    }
  }

  async addProject(): Promise<void> {
    const workspaceFolders = vscode.workspace.workspaceFolders;

    // Show options: select from workspace or browse for folder
    const options: vscode.QuickPickItem[] = [
      { label: '$(folder-opened) Browse Folder...', description: 'Select a folder from file system' }
    ];

    // If workspace is open, add workspace subdirectories option
    if (workspaceFolders && workspaceFolders.length > 0) {
      options.unshift({
        label: '$(list-flat) Select from Workspace',
        description: 'Choose from current workspace subdirectories'
      });
    }

    const choice = await vscode.window.showQuickPick(options, {
      placeHolder: 'Add Project Folder'
    });

    if (!choice) {
      return;
    }

    if (choice.label.includes('Browse Folder')) {
      await this.browseForFolder();
    } else {
      await this.selectFromWorkspace();
    }
  }

  private async browseForFolder(): Promise<void> {
    const uris = await vscode.window.showOpenDialog({
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: true,
      openLabel: 'Select Project Folder(s)'
    });

    if (!uris || uris.length === 0) {
      return;
    }

    const remaining = MAX_PROJECTS - this.projects.length;
    const toAdd = uris.slice(0, remaining);

    for (const uri of toAdd) {
      const folderPath = uri.fsPath;
      if (this.projects.some(p => p.path === folderPath)) {
        continue;
      }
      const project: Project = { name: path.basename(folderPath), path: folderPath };
      this.projects.push(project);
    }

    if (uris.length > remaining) {
      vscode.window.showWarningMessage(`Only ${remaining} more projects can be added.`);
    }

    if (this.projects.length > 0 && !this.currentProject) {
      this.currentProject = this.projects[0];
    }

    this.saveToStorage();
    this._onDidChangeProjects.fire();
  }

  private async selectFromWorkspace(): Promise<void> {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
      vscode.window.showWarningMessage('No workspace folder open.');
      return;
    }

    const rootPath = workspaceFolders[0].uri.fsPath;
    const subdirs = this.getSubdirectories(rootPath);

    if (subdirs.length === 0) {
      vscode.window.showInformationMessage('No subdirectories found in workspace root.');
      return;
    }

    const availableDirs = subdirs.filter(d => !this.projects.some(p => p.path === d.path));

    if (availableDirs.length === 0) {
      vscode.window.showInformationMessage('All subdirectories are already added.');
      return;
    }

    const items = availableDirs.map(d => ({
      label: d.name,
      description: d.path,
      picked: false
    }));

    const selected = await vscode.window.showQuickPick(items, {
      canPickMany: true,
      placeHolder: 'Select project folders to add'
    });

    if (!selected || selected.length === 0) {
      return;
    }

    const remaining = MAX_PROJECTS - this.projects.length;
    const toAdd = selected.slice(0, remaining);

    for (const item of toAdd) {
      const project: Project = { name: item.label, path: item.description! };
      this.projects.push(project);
    }

    if (selected.length > remaining) {
      vscode.window.showWarningMessage(`Only ${remaining} more projects can be added.`);
    }

    if (this.projects.length > 0 && !this.currentProject) {
      this.currentProject = this.projects[0];
    }

    this.saveToStorage();
    this._onDidChangeProjects.fire();
  }

  async removeCurrentProject(): Promise<void> {
    if (!this.currentProject) {
      vscode.window.showInformationMessage('No project selected.');
      return;
    }

    this.projects = this.projects.filter(p => p.path !== this.currentProject!.path);
    this.currentProject = this.projects.length > 0 ? this.projects[0] : undefined;
    this.saveToStorage();
    this._onDidChangeProjects.fire();
  }

  setCurrentProject(project: Project): void {
    this.currentProject = project;
    this.saveToStorage();
    this._onDidChangeProjects.fire();
  }

  findProjectByFilePath(filePath: string): Project | undefined {
    // Find the project whose path is a prefix of the file path
    // Use the longest match to handle nested projects correctly
    let bestMatch: Project | undefined;
    let bestMatchLength = 0;

    for (const project of this.projects) {
      if (filePath.startsWith(project.path) && project.path.length > bestMatchLength) {
        bestMatch = project;
        bestMatchLength = project.path.length;
      }
    }

    return bestMatch;
  }

  private getSubdirectories(rootPath: string): Project[] {
    try {
      const entries = fs.readdirSync(rootPath, { withFileTypes: true });
      const dirs: Project[] = [];

      for (const entry of entries) {
        if (entry.isDirectory() && !entry.name.startsWith('.') && !EXCLUDED_DIRS.has(entry.name)) {
          dirs.push({
            name: entry.name,
            path: path.join(rootPath, entry.name)
          });
        }
      }

      return dirs.sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      return [];
    }
  }

  private loadFromStorage(): void {
    try {
      const stored = this.context.globalState.get<Project[]>(STORAGE_KEY);
      if (stored && Array.isArray(stored)) {
        this.projects = stored.filter(p => fs.existsSync(p.path));
      }

      const currentPath = this.context.globalState.get<string>(CURRENT_PROJECT_KEY);
      if (currentPath) {
        this.currentProject = this.projects.find(p => p.path === currentPath);
      }

      if (!this.currentProject && this.projects.length > 0) {
        this.currentProject = this.projects[0];
      }
    } catch {
      this.projects = [];
      this.currentProject = undefined;
    }
  }

  private saveToStorage(): void {
    this.context.globalState.update(STORAGE_KEY, this.projects);
    this.context.globalState.update(CURRENT_PROJECT_KEY, this.currentProject?.path);
  }
}
