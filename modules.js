/* 新模块只需在此注册，并将独立入口放到 modules/<id>/index.html。 */
window.ANALYSIS_MODULES = Object.freeze([
  {id:'data-dashboard', name:'测量数据看板', group:'数据管理', icon:'dashboard', tone:'blue', status:'ready', entry:'./modules/data-dashboard/index.html', description:'多组 CSV 数据导入、坐标表格编辑、最大值与最小值统计、误差范围、搜索与分组导出。', tags:['CSV','表格编辑','误差范围','撤销重做']},
  {id:'thickness', name:'测厚分析', group:'尺寸与形貌', icon:'thickness', tone:'blue', status:'ready', entry:'./modules/thickness/index.html', description:'多批次测厚、工件分段、标定验证、频谱、空间选区、GR&R 和 PPT 报告。', tags:['CSV/TXT','统计分析','PPT / PDF / Excel / HTML 报告']},
  {id:'flatness', name:'平面度分析', group:'尺寸与形貌', icon:'plane', tone:'teal', status:'ready', entry:'./modules/flatness/index.html', description:'自动识别 XYZ 高度字段，最小二乘与最小区域近似评定，二维偏差分布与三维点云。', tags:['XYZ','LS/MZ','偏差分布','CSV报告']},
  {id:'step', name:'段差分析', group:'尺寸与形貌', icon:'step', tone:'amber', status:'ready', entry:'./modules/step/index.html', description:'选择参考与目标区域，计算高度差、区域均值及波动，查看测量轮廓并导出结果。', tags:['高度差','区域分析','测量轮廓','CSV']},
  {id:'repeatability', name:'重复性分析', group:'精度与稳定性', icon:'repeat', tone:'violet', status:'ready', entry:'./modules/repeatability/index.html', description:'批量导入不同列顺序的测量数据，按批次计算标准差与极差、过滤设备无效码、曲线自动对齐，并支持同测点严格匹配重复性。', tags:['CSV/TXT','批量对比','同测点重复性','高清趋势图']},
  {id:'roughness', name:'表面粗糙度分析', group:'精度与稳定性', icon:'wave', tone:'slate', status:'ready', entry:'./modules/roughness/index.html', description:'从一维轮廓数据计算粗糙度相关参数，支持采样单位及评定区间设置、轮廓对比和结果导出。', tags:['Ra/Rq/Rp/Rv','Rz/Rt','轮廓数据','CSV']}
]);