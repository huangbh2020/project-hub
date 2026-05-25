# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

Claude Code File Context 是一个 VS Code 扩展，用于在侧边栏浏览工作区子项目文件树，并支持将文件拖放到 Claude Code 输入框作为上下文。

## 开发命令

```bash
# 编译 TypeScript
npm run compile

# 监听模式编译
npm run watch

# 打包扩展（生成 .vsix 文件）
npx vsce package --allow-missing-repository

# 安装扩展到 VS Code
code --install-extension claude-code-file-context-0.1.0.vsix --force
```

## 架构

扩展采用 VS Code 原生 TreeView 实现，主要由三个 Provider 组成：

- **ProjectManager** (`src/projectManager.ts`) - 核心状态管理，负责项目的添加/移除/切换和跨会话持久化（通过 `globalState`）
- **ProjectListProvider** (`src/projectListProvider.ts`) - 顶部项目列表视图，显示已添加项目并支持点击切换
- **FileTreeProvider** (`src/fileTreeProvider.ts`) - 文件树视图，显示当前项目的目录结构，支持拖拽和自动定位

扩展入口 `src/extension.ts` 负责注册所有 TreeView、命令和事件监听。

## 关键实现细节

- 项目来源支持两种方式：从工作区子目录选择或从文件系统浏览选择
- 最多保存 10 个项目，排除 `node_modules`、`.git`、`dist` 等常见目录
- 项目数据通过 `globalState` 持久化，跨会话保留
- 激活的项目显示蓝色图标和勾选标记，视觉区分明显
- File Tree 视图标题动态显示当前项目名称（如 "File Tree: my-app"）
- 文件拖拽使用 `text/uri-list` MIME 类型，目标是 Claude Code 输入框
- **自动定位与项目切换**：切换编辑器文件时，自动检测文件所属项目并切换，然后定位到文件树对应位置
- `reveal()` 依赖 `getParent()` 动态构建父节点链，无需预先展开目录

## 测试扩展

1. 在 VS Code 中按 `F5` 启动调试宿主
2. 或打包后安装：`npx vsce package --allow-missing-repository && code --install-extension *.vsix --force`
3. 重新加载 VS Code 窗口，在活动栏点击图标打开侧边栏
