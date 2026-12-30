const sources = {
  double: { sourceUrl: 'https://live.16fan.com/info/167359.html', sourceName: '十六番 · 摄影者原帖', author: 'Doubleliker' },
  style: { sourceUrl: 'https://www.hk01.com/旅遊/1052513/澳門打卡攻略-倫敦人-巴黎人-威尼斯人6大拍攝機位-唔駛人迫人', sourceName: '香港01 · 摄影机位专题', author: 'ShenzhenStyle' },
  girls: { sourceUrl: 'https://agirls.aotter.net/post/53262', sourceName: '电獭少女 · 作者实拍与站位教学', author: '宇恩 / 电獭少女' },
  eric: { sourceUrl: 'https://ericgo.com/2015-03-26-237/', sourceName: '艾瑞克 Go · 作者实拍', author: 'Eric 李昂霖' },
  guide: { sourceUrl: 'https://www.57lvyou.com/11253640.html', sourceName: '我去旅游 · 摄影机位文章', author: '原摄影者未署名，原文收录' },
  lane: { sourceUrl: 'https://www.57lvyou.com/01089127.html', sourceName: '我去旅游 · 恋爱巷取景攻略', author: '原摄影者未署名，原文收录' }
};
const precision = '公开攻略定位到路段 / 平台，约位需现场微调；不是原片 EXIF 坐标';
const cameras = {
  paulSide: { lat:22.19725, lng:113.54053, label:'恋爱巷上口石阶旁 · 朝大三巴仰拍', precision, basis:'作者实拍站位说明 + OpenStreetMap 恋爱巷 way306982652 的街段范围' },
  paulWindow: { lat:22.197, lng:113.541, label:'UNIQLO 大三巴前店 · 临广场拱窗', precision:'图钉仅标建筑周边约100米范围；具体楼层、拱窗与入口须现场询问，不是窗边 GPS', basis:'Doubleliker 原帖：正对大三巴的优衣库建筑内拱窗' },
  loveLower: { lat:22.19704, lng:113.54032, label:'恋爱巷下口 · 回望彩色街屋', precision, basis:'作者实拍站位说明 + OpenStreetMap 恋爱巷 way306982652 的下口范围' },
  loveSky: { lat:22.19715, lng:113.54045, label:'恋爱巷中段 · 两侧彩楼向上取景', precision, basis:'公开取景说明 + OpenStreetMap 恋爱巷中段范围' },
  senado: { lat:22.19375, lng:113.53992, label:'议事亭前地喷泉外圈 · 面向广场建筑', precision, basis:'作者实拍站位说明 + OpenStreetMap 广场 way192573684' },
  guia: { lat:22.19425, lng:113.54560, label:'东望洋新街人行道 · 朝南取新葡京', precision, basis:'作者实拍站位说明 + OpenStreetMap 东望洋新街 way1033527359 的路段范围' },
  taipa: { lat:22.15375, lng:113.55965, label:'龙环葡韵海边马路 · 住宅拱廊对面步道', precision, basis:'作者实拍站位说明 + OpenStreetMap museum node4664838891 对面公共步道' },
  bridge: { lat:22.1457, lng:113.5641, label:'四季连廊临伦敦人一端 · 室外平台', precision:'图钉标连廊一带约150米范围；未核对具体电梯与平台入口，不是楼层 GPS', basis:'ShenzhenStyle 机位专题：伦敦人门口乘电梯上四季连廊，由平台与楼梯取景' },
  londonArch: { lat:22.1452, lng:113.5645, label:'伦敦人入口旁拱廊 · 正对英式建筑立面', precision:'入口长廊一带约100米范围，门洞须按原图现场微调', basis:'ShenzhenStyle 机位专题：伦敦人门前拱形门洞与入口长廊' },
  londonCanopy: { lat:22.1453, lng:113.5644, label:'伦敦人入口水晶金殿雨棚旁 · 开放人行区', precision:'入口雨棚一带约100米范围，按现场开放步道取景', basis:'ShenzhenStyle 实拍：入口弧形雨棚及雨后地面倒影' },
  parisGarden: { lat:22.1433, lng:113.56315, label:'巴黎人花园 · 马路对面草坪 / 绿篱步道', precision:'花园一带约100米范围，未核对具体绿篱开口，须现场微调', basis:'作者原帖：巴黎人马路对面花园；OpenStreetMap 公共步道范围参考，非铁塔中心点' },
  parisColonnade: { lat:22.1431, lng:113.5633, label:'巴黎人花园边缘廊柱 · 用拱门框住铁塔', precision:'花园边缘约100米范围，具体廊柱开口须按原图现场辨认', basis:'ShenzhenStyle 机位专题巴黎人花园照片：廊柱框景' },
  venetianArch: { lat:22.14632, lng:113.56089, label:'威尼斯人室外嘆息桥拱窗 · 开放桥面', precision, basis:'ShenzhenStyle 机位专题：嘆息桥拱形窗口，摄影者在转角错位拍摄' },
  venetianClock: { lat:22.14580, lng:113.56167, label:'威尼斯人门前自动扶梯顶端平台 · 面向伦敦人钟楼', precision, basis:'ShenzhenStyle 机位专题：威尼斯人门前电梯顶端平台角拍大笨钟' }
};
function photo(id, spotId, title, local, source, camera, lens, time, view = 'ground', notes = '', routeStopId = spotId) {
  return { id, spotId, routeStopId, title, file:`assets/shots/macau-${local}.jpg`, ...sources[source], camera:cameras[camera], lens, time, view,
    shootingPosition:cameras[camera].label,
    notes: notes || '照片用于构图参考；保留摄影者原图。现场客流、天气、装饰与开放范围可能变化。',
    rights:'摄影参考图，版权归原摄影者；保留原图水印与出处，不代表获得再许可。' };
}
export const macauFrames = [
  photo('paul-stonewall','st-pauls','石阶侧拍 · 人物与牌坊同框','double-1','double','paulSide','1×–2×，略低机位仰拍','上午 / 柔和日光'),
  photo('paul-window','st-pauls','拱窗框景 · 把大三巴放进画框','double-4','double','paulWindow','1×，拱窗作前景','店铺营业且允许拍摄时','public-terrace','店内机位，不保证开放或允许拍摄；先问工作人员，不影响购物。旧图节庆摆设不可照搬。'),
  photo('paul-side-path','st-pauls','侧边小径 · 绿篱与牌坊的层次','paul-side','girls','paulSide','1×，让侧边小路形成引导线','白天'),
  photo('love-pastel-portrait','love-lane','反向街景 · 彩色老城与人像','double-5','double','loveLower','2×，用前景花朵增加层次','白天'),
  photo('love-look-up','love-lane','仰望彩楼 · 留一线蓝天','love-b','lane','loveSky','0.5×–1×，抬高取景、保持人物少而干净','晴天白天'),
  photo('guia-city-portrait','guia','老街人像 · 新葡京长焦压缩','double-2','double','guia','2×–3× 中长焦；人物必须在人行道','白天','ground','原图的站位只能作构图参考；现场拍摄必须站在人行道，绝不站到车道或路口中央。'),
  photo('guia-neon','guia','新旧城市 · 暖色街灯夜景','guia-a','guide','guia','2×–3×，稳住手机或相机','入夜后；本次白天经过不必为夜景折返','ground','这是夜景构图备选，本次澳门主线白天经过此处；不推荐为了复刻夜色横跨城区折返。'),
  photo('senado-fountain-portrait','senado','喷泉人像 · 波浪地砖与葡式街区','senado-fountain','girls','senado','1×–2×，人物与喷泉错位','白天'),
  photo('taipa-mint-portrait','taipa-houses','薄荷绿拱廊 · 人像留白','taipa-eric-b','eric','taipa','1×，人物站拱廊边，留建筑线条','下午柔和日光','ground','作者旧实拍。拍摄在外部公共步道，不以付费入馆为前提；不进入关闭的台阶与门廊。'),
  photo('taipa-mint-wide','taipa-houses','正面立面 · 把人物放小','taipa-eric-a','eric','taipa','1×，先校正垂直线，再让人物入画','白天'),
  photo('venetian-arch-portrait','venetian','嘆息桥拱窗 · 白色雕花人像','19','style','venetianArch','1×–2×，摄影者在相邻拱窗错位取景','白天','public-terrace','只在允许进入的开放桥面拍摄，不跨栏、不堵住游客通道。'),
  photo('venetian-clock-view','venetian','平台望钟楼 · 英伦立面压缩','20','style','venetianClock','2×–3×，取钟楼与建筑线条','白天','public-terrace','这是从威尼斯人一侧拍伦敦人，不是站在钟楼脚下；地图定位的是摄影者的平台。'),
  photo('london-terrace-portrait','londoner','四季连廊 · 红巴士与人物同框','4','style','bridge','1×–2×，人靠平台栏杆安全内侧','白天','public-terrace','可步行 / 电梯到达的平台，不是无人机。商场或连廊封闭时跳过，不擅闯。'),
  photo('london-terrace-night','londoner','四季连廊 · 红巴士英伦夜色','6','style','bridge','2×，等红巴士停稳再拍','入夜后','public-terrace','与白天人像是同一片平台，无需为两张照片多走一圈。返程时间紧就不等亮灯。'),
  photo('london-arch-night','londoner','灯窗拱廊 · 夜色中的剪影','11','style','londonArch','2×，人物与明亮拱窗错位','入夜后'),
  photo('london-rain-canopy','londoner','雨棚曲线 · 雨后倒影','12','style','londonCanopy','1×，低角度让雨棚曲线引导视线','雨后 / 夜景','ground','雨后倒影是有条件机位；晴天拍不到同样水面。不要为了倒影向通道泼水或妨碍车辆。'),
  photo('paris-hedge-portrait','parisian','迷宫绿篱 · 铁塔人像','double-3','double','parisGarden','1×–2×，人物放在绿篱步道里','下午 / 日落前','ground','只在花园开放步道取景，不踩草坪、绿篱或封闭区域。'),
  photo('paris-garden-classic','parisian','花园正面 · 完整铁塔与层次','17','style','parisGarden','1×，保持手机竖直，铁塔完整入画','白天'),
  photo('paris-colonnade-portrait','parisian','拱廊框景 · 把铁塔放进远方','18','style','parisColonnade','1×，人物站廊柱框内','白天','ground','花园及廊柱开放以现场管理为准；不保证任何时候都能进入同一位置。'),
  photo('paris-night-from-bridge','parisian','连廊远望 · 铁塔蓝调夜色','8','style','bridge','2×–3×，由四季连廊方向远拍','入夜后','public-terrace','摄影者站四季连廊，不在巴黎人花园；已按真实取景方向单独标点，路线归入伦敦人连廊站，避免从花园折返。','londoner')
];
