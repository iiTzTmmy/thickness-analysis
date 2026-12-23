/* 新模块只需在此注册，并将独立入口放到 modules/<id>/index.html。 */
window.ANALYSIS_MODULES = Object.freeze([
  {id:'data-dashboard', name:'测量数据看板', group:'数据管理', icon:'dashboard', tone:'blue', status:'ready', entry:'./modules/data-dashboard/index.html', description:'多组 CSV 数据导入、坐标表格编辑、最大值与最小值统计、误差范围、搜索与分组导出。', tags:['CSV','表格编辑','误差范围','撤销重做']},
  {id:'thickness', name:'测厚分析', group:'尺寸与形貌', icon:'thickness', tone:'blue', status:'ready', entry:'./modules/thickness/index.html', description:'厚度统计、重复测量对比、曲线、二维伪彩及三维表面图。', tags:['CSV/TXT','统计分析','测试报告']},
  {id:'flatness', name:'平面度分析', group:'尺寸与形貌', icon:'plane', tone:'teal', status:'ready', entry:'./modules/flatness/index.html', description:'自动识别 XYZ 高度字段，最小二乘与最小区域近似评定，二维偏差分布与三维点云。', tags:['XYZ','LS/MZ','偏差分布','CSV报告']},
  {id:'step', name:'段差分析', group:'尺寸与形貌', icon:'step', tone:'amber', status:'planned', description:'识别不同测量区域的高度变化，计算段差与区域均值。', tags:['高度差','区域分析']},
  {id:'repeatability', name:'重复性分析', group:'精度与稳定性', icon:'repeat', tone:'violet', status:'ready', entry:'./modules/repeatability/index.html', description:'批量导入不同列顺序的测量数据，按批次计算标准差与极差、过滤设备无效码、曲线自动对齐。', tags:['CSV/TXT','批量对比','动态重复性','高清趋势图']},
  {id:'roughness', name:'表面粗糙度分析', group:'精度与稳定性', icon:'wave', tone:'slate', status:'planned', description:'预留轮廓与表面参数分析入口，后续结合实际采样和滤波标准接入。', tags:['轮廓数据','表面参数']}
]);