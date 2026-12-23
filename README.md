# 数据分析工作台
面向工业精密测量的静态模块化工作台，仍使用 GitHub Pages 原地址。没有后端，也不改变现有测厚计算和报告流程。

## 目录结构
- `index.html`：统一工作台和模块总览
- `workspace.css`：导航、卡片、响应式布局
- `module-theme.css`：四个独立模块的统一配色、字体、卡片、按钮、表格及标题样式；新增模块在 `<html>` 添加 `data-workspace-module`，并在自身 CSS 后引入 `../../module-theme.css`。
- `modules.js`：模块注册表（标题、分组、图标、状态、入口）
- `workspace.js`：根据注册表自动生成菜单、筛选、卡片及 hash 路由
- `modules/data-dashboard/index.html`：原[测量数据看板](https://github.com/iiTzTmmy/measurement-data-dashboard)，基于提交 `e6dbef82fd729f3178a7701ee7f59f355a35c14a`；保留原表格、计算、编辑和导出逻辑，仅适配内嵌容器与下载。
- `modules/step/index.html`：段差分析，选择参考/目标区域，计算带符号和绝对高度差及区域统计；独立模块。
- `modules/roughness/index.html`：一维轮廓粗糙度参数分析，明确采样、滤波、取样区间和参数定义；独立模块。数值结果不代表标准认证。
- `modules/flatness/index.html`：用户上传的平面度 V2.2 高度字段自动识别版；保持 LS/MZ 数值近似、逐点偏差及原算法，仅调整内嵌布局与报告下载。
- `modules/repeatability/index.html`：基于用户上传的重复性验证分析进行优化，独立文件映射、单位和无效码过滤、按原始序号绘图、可选自动横向对齐；`repeatability-core.js` 为纯计算函数，`repeatability.js` 为界面与导出。
- `modules/thickness/index.html`：原测厚分析台入口，独立模块
- `app.js` / `export.js`：原测厚计算及报告功能
- `tests/regression.cjs`：测厚回归测试

## 工作台布局
- 左上角「收起导航 / 展开导航」独立控制左侧导航栏，自动记住本浏览器的折叠状态；右侧工作区自适应宽度。
- 仍可使用「展开工作区」聚焦模式，恢复布局时保留之前的导航偏好；切换布局不会重新加载模块。

## 数据导入保护
- 重复性默认追加新批次，亦可手动选择替换。替换实测数据、清空或载入示例须确认；全部读取失败保留当前结果；累计最多 100 万记录。
- 平面度、重复性、段差和表面粗糙度都可拖放 CSV/TXT/TSV 或按原按钮导入（平面度一次只处理一个文件）。不支持的扩展名或超出单文件模式的拖放会提示，保持原数据。
- 段差和粗糙度新增刷新离开保护；粗糙度成功导入实测后移除模拟示例，防止混淆。原计算、数据导出保持不变。

## 添加新分析模块
1. 创建 `modules/<id>/index.html`，其中可引用本模块独立的 CSS/JS。
2. 在 `modules.js` 中注册：`{id:'flatness',name:'平面度分析',group:'尺寸与形貌',icon:'plane',tone:'teal',status:'ready',entry:'./modules/flatness/index.html',description:'...',tags:['XYZ']}`。
3. 总览、菜单、筛选和路由会自动生成，无需修改其他模块代码。规划中的模块应标为 `planned`，不要提供不可用入口。
4. 模块使用同源 iframe 隔离运行，工作台内切换模块时保留已打开模块的页面状态（刷新或关闭页面仍会丢失内存数据）。嵌入式报告下载可调用同源父页面的 `saveWorkspaceFile(blob, filename)`。通过 `#thickness` 直达测厚分析；也可在模块页点击独立打开。
5. 检查移动端、导入校验、实际统计口径和导出能力后再发布。不要将设备无效读数、缺值或未完成模块显示为正常结果。

## 验证
在仓库根目录执行 `node tests/regression.cjs`（测厚回归）与 `node --check workspace.js`（工作台语法）。

### 工作区标签和重复性批次管理
- 顶部已打开标签可独立关闭。关闭前明确提示该模块的本地工作区会被清除；其它已打开模块和数据不受影响。重新打开即为新工作区。
- 重复性分析中可勾选单个或多个导入批次、全选并移除。确认后对剩余批次重新计算统计、趋势及导出；仅移除浏览器内的记录，不删除磁盘上的源文件。
- 浏览器回归页：`tests/workflow-tabs.html`（标签、批次移除及统计联动）、`tests/import-safety.html`（导入与数据保护）。
