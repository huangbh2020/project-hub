import * as vscode from 'vscode';
import { ProjectManager } from './projectManager';
import { FileTreeProvider } from './fileTreeProvider';
import { ProjectListProvider } from './projectListProvider';

export function activate(context: vscode.ExtensionContext) {
  const projectManager = new ProjectManager(context);
  const fileTreeProvider = new FileTreeProvider(projectManager);
  const projectListProvider = new ProjectListProvider(projectManager);

  // Register TreeViews
  const projectListView = vscode.window.createTreeView('projectHub.projectList', {
    treeDataProvider: projectListProvider
  });

  const fileTreeView = vscode.window.createTreeView('projectHub.fileTree', {
    treeDataProvider: fileTreeProvider,
    dragAndDropController: fileTreeProvider
  });

  // Set the tree view reference for reveal functionality
  fileTreeProvider.setTreeView(fileTreeView);

  // Function to update file tree title based on current project
  const updateFileTreeTitle = () => {
    const project = projectManager.getCurrentProject();
    if (project) {
      fileTreeView.title = project.name;
    } else {
      fileTreeView.title = 'File Tree';
    }
  };

  // Update title on project changes
  projectManager.onDidChangeProjects(() => {
    updateFileTreeTitle();
  });

  // Initial title update
  updateFileTreeTitle();

  // Register commands
  context.subscriptions.push(
    vscode.commands.registerCommand('projectHub.switchProject', (project) => {
      projectManager.setCurrentProject(project);
    }),

    vscode.commands.registerCommand('projectHub.selectProject', async () => {
      await projectManager.selectProject();
    }),

    vscode.commands.registerCommand('projectHub.addProject', async () => {
      await projectManager.addProject();
    }),

    vscode.commands.registerCommand('projectHub.removeProject', async () => {
      await projectManager.removeCurrentProject();
    }),

    vscode.commands.registerCommand('projectHub.refresh', () => {
      fileTreeProvider.refresh();
    }),

    vscode.commands.registerCommand('projectHub.openFile', (item) => {
      const filePath = typeof item === 'string' ? item : item.filePath;
      vscode.window.showTextDocument(vscode.Uri.file(filePath));
    }),

    vscode.commands.registerCommand('projectHub.revealInExplorer', (item) => {
      const filePath = typeof item === 'string' ? item : item.filePath;
      vscode.commands.executeCommand('revealFileInOS', vscode.Uri.file(filePath));
    }),

    vscode.commands.registerCommand('projectHub.copyPath', (item) => {
      const filePath = typeof item === 'string' ? item : item.filePath;
      vscode.env.clipboard.writeText(filePath);
      vscode.window.showInformationMessage('Path copied to clipboard');
    }),

    vscode.commands.registerCommand('projectHub.copyRelativePath', (item) => {
      const filePath = typeof item === 'string' ? item : item.filePath;
      const currentProject = projectManager.getCurrentProject();
      if (currentProject) {
        const relativePath = filePath.substring(currentProject.path.length + 1);
        vscode.env.clipboard.writeText(relativePath);
        vscode.window.showInformationMessage('Relative path copied to clipboard');
      } else {
        vscode.env.clipboard.writeText(filePath);
        vscode.window.showInformationMessage('Path copied to clipboard');
      }
    })
  );

  // Auto-reveal file in tree when active editor changes
  // Also auto-switch project if the file belongs to a different project
  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (editor) {
        const filePath = editor.document.uri.fsPath;
        const currentProject = projectManager.getCurrentProject();

        if (currentProject && filePath.startsWith(currentProject.path)) {
          fileTreeProvider.reveal(filePath);
          return;
        }

        const targetProject = projectManager.findProjectByFilePath(filePath);
        if (targetProject) {
          projectManager.setCurrentProject(targetProject);
          setTimeout(() => {
            fileTreeProvider.reveal(filePath);
          }, 300);
        }
      }
    })
  );

  // Also reveal the current file on activation
  if (vscode.window.activeTextEditor) {
    const filePath = vscode.window.activeTextEditor.document.uri.fsPath;
    const currentProject = projectManager.getCurrentProject();

    if (currentProject && filePath.startsWith(currentProject.path)) {
      fileTreeProvider.reveal(filePath);
    } else {
      const targetProject = projectManager.findProjectByFilePath(filePath);
      if (targetProject) {
        projectManager.setCurrentProject(targetProject);
        setTimeout(() => {
          fileTreeProvider.reveal(filePath);
        }, 300);
      }
    }
  }

  context.subscriptions.push(projectListView, fileTreeView);
}

export function deactivate() {}
