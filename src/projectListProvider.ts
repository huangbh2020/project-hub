import * as vscode from 'vscode';
import { ProjectManager, Project } from './projectManager';

export class ProjectItem extends vscode.TreeItem {
  constructor(
    public readonly project: Project,
    public readonly isActive: boolean
  ) {
    super(project.name, vscode.TreeItemCollapsibleState.None);

    this.description = isActive ? '● Current' : '';
    this.contextValue = isActive ? 'activeProject' : 'project';

    this.command = {
      command: 'projectHub.switchProject',
      title: 'Switch Project',
      arguments: [project]
    };

    // Active project gets deeper color styling
    if (isActive) {
      this.iconPath = new vscode.ThemeIcon('folder-library', new vscode.ThemeColor('charts.blue'));
    } else {
      this.iconPath = new vscode.ThemeIcon('folder');
    }
  }
}

export class ProjectListProvider implements vscode.TreeDataProvider<ProjectItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<ProjectItem | undefined | null | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private projectManager: ProjectManager) {
    projectManager.onDidChangeProjects(() => {
      this.refresh();
    });
  }

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: ProjectItem): vscode.TreeItem {
    return element;
  }

  getChildren(): ProjectItem[] {
    const projects = this.projectManager.getProjects();
    const current = this.projectManager.getCurrentProject();

    return projects.map(p => new ProjectItem(p, p.path === current?.path));
  }
}
