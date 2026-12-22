// The original 205 records keep their wording, links and dates. These citations
// point to the subsections actually used, including different codex editions.
const lex = (path, title) => ({ title, url: 'https://wh40k.lexicanum.com/wiki/' + path });
const result = {};
const key = n => 'wh-' + String(n).padStart(3, '0');
const survey = 'War_in_Heaven_(Necron)#';
const fifth = '第 5 版，第 6–7 页';
const third = '第 3 版，第 24–26 页';
function section(anchor, label, pages) {
  return lex(survey + anchor, '天堂之战 · ' + label + (pages ? '（《太空死灵》' + pages + '）' : ''));
}
const prelude = section('Prelude', '战前的两个文明', fifth);
const first = section('The_First_Conflict', '第一次交锋', fifth);
const retreat = section('The_First_Conflict', '退往银河边缘', third);
const pact = section('The_Coming_of_the_C.27tan', '星神现身', fifth);
const breach = section('The_Second_Conflict', '死灵攻入网道', fifth);
const harvest = section('The_Second_Conflict', '星神自相残杀', third);
const young = section('The_Young_Races', '年轻种族', third);
const counter = section('The_Third_Conflict', '灵能反攻', third);
const plague = section('Enslaver_Plague', '奴役者瘟疫', third);
const uprising = section('Necron_Victory', '死灵反叛', fifth);
const ending = section('Aftermath', '战后', fifth);
const stars = lex('C%27tan#Origins', '星神 · 起源');
const old = lex('Old_Ones#History', '古圣 · 早期历史');
const dying = lex('Necrontyr#Origins', '惧亡者 · 母星');
const discovery = lex('C%27tan#C.27tan_Incarnate', '星神 · 得到肉身的几种记载');
const deceit = lex('C%27tan#Fall_of_the_Necrontyr', '星神 · 惧亡者的末日');
const furnace = lex('Biotransference#Background', '生体转化（《太空死灵》第 8 版，第 9–12 页）');
const gate = lex('Dolmen_Gate#History', '巨石之门（《太空死灵》第 5 版，第 8 页）');
const king = lex('Szarekh#War_in_Heaven', '萨雷克 · 天堂之战');
const pylon = lex('Pylon#Cadian_Pylons', '卡迪亚的方尖碑');
const rebellion = lex('Necron_Revolt#History', '死灵反叛 · 各星神的下落');
const sleep = lex('Great_Sleep#History', '大长眠 · 墓穴世界的命运');
function war(n, readingText, refs, options = {}) {
  result[key(n)] = { readingText, readingSources: refs, ...options };
}

war(17, '星神的传说要从第一批恒星讲起。那时连行星都还没冷却，恒星周围已经有了以辐射为食的生命。许多个纪元后，惧亡者才替它们取了名字。', [stars, prelude]);
war(18, '一颗恒星足够养活一尊星神。它的躯体随星体铺展，思绪在炽热的等离子体里流动。岩石上那些微小的生灵远在它的感知之外。', [stars, prelude]);
war(19, '当一颗恒星渐渐衰老，星神就沿着磁力线离去，寻找下一处食场。很长一段时间里，它们对两颗恒星之间的行星毫无兴趣。', [stars, prelude]);
war(20, '在星神汲取恒星能量的岁月里，行星表面也出现了智慧生命。其中有一族早早掌握了穿越星际的办法，后世称他们为古圣。', [old, prelude]);
war(21, '古圣观察天体运行，逐渐摸清了星球之间的距离，也找到了绕开这段距离的办法。他们把对其他维度的认识用在了航行上。', [old, prelude]);
war(22, '古圣用一道道传送门连接遥远的星球。舰队从一端驶入，可以穿过现实空间之外的通路，从另一端出现。后来，灵族继承并拓展了这套网道。', [lex('Webway#Ancient_History', '网道 · 远古史'), prelude]);
war(23, '古圣沿着网道抵达新的星球，培育当地的生命。有的物种刚刚萌芽，有的已能思考。古圣会在它们的演化中插上一手。', [old, prelude]);
war(24, '等到惧亡者的远航船遇见古圣，后者的门户已遍布银河。远隔千百个星系的领地，古圣派一支船队穿过网道便能照应。', [old, prelude]);
war(25, '惧亡者母星的太阳终日放出强烈辐射。疾病和肿瘤夺走了一代又一代人的性命，连王族也很难活到高龄。', [dying, prelude], { readingDate: '远古 · 迁出母星以前' });
war(26, '在惧亡者的城市里，先人长眠的陵墓比活人的居所更显眼。一个人的寿命很短，家族的名字却可以刻在石上，留给许多代人读。', [lex('Necrontyr#Lifespan_and_Death', '惧亡者 · 寿命与丧葬'), prelude]);
war(27, '惧亡者把乘员送进静滞舱，任由缓慢的星舰穿过星海。殖民者终于走出了母星太阳的照射范围，短寿的命运却跟到了新家。', [dying, prelude]);
war(28, '各王朝之上有三位君主共掌大权，合称三执政。居首的君主借另外两位之口颁布命令，因而得名「沉默之王」。最后一位是萨雷汗王朝的萨雷克。', [lex('Triarch', '三执政 · 王朝与议会'), prelude]);
war(29, '惧亡者的殖民船终于遇见了另一群星际旅行者。古圣能在几乎不见衰老的漫长一生里往返银河，惧亡者为一次远航就得动用静滞舱。', [prelude, lex('Necrontyr#The_Meeting_of_the_Races', '惧亡者 · 两族相遇')]);
war(30, '惧亡者向古圣求取长生的秘密，遭到拒绝。对饱受病痛的王朝来说，眼看着邻居坐享漫长的寿命，比输掉一场战役更难忍受。', [first, lex('Old_Ones#The_War_in_Heaven', '古圣 · 天堂之战')]);
war(31, '疆土越扩越远，有些王朝不愿再听命于三执政。争夺独立的战事从一个星系烧到下一个星系，后来被统称为分裂战争。', [prelude, lex('Triarch', '三执政与分裂战争')]);
war(32, '三执政想让交战的王朝重新集结。他们需要一个各家都忌惮、又都有理由怨恨的对手。拒绝传授长生之法的古圣恰好符合条件。', [prelude, first]);
war(33, '三执政向古圣开战。许多王朝放下了彼此间的争执，把原先用于内战的舰队调往同一条战线。', [first]);
war(34, '惧亡者的舰队开到一处，古圣已经沿网道转往另一处。久战之下，惧亡者丢掉大片疆土，一路退到银河边缘的光环星域。', [retreat, lex('Webway#Ancient_History', '网道与古圣的防线')]);
war(35, '只要还看得见胜算，王朝就肯服从三执政的调遣。连年败退后，越来越多的君主重新盘算起各自的领地。', [first], { readingDate: '第一次交锋之后' });
war(36, '惧亡者又把武器对准了同族。第二次分裂战争爆发时，古圣已经腾出手来，继续在银河各处培育生命。', [first, retreat], { readingDate: '第一次交锋之后' });
war(37, '惧亡者第一次接触星神的经过，留下了几种说法。灵族的传说里，惧亡者对古圣的怨恨传到了星海深处，引来了以恒星为食的生灵。', [discovery, pact]);
war(38, '还有一种说法从母星的太阳讲起。为了弄清辐射如何损伤身体，惧亡者长年观测恒星。观测得够久，他们才意识到，恒星上有东西在活动。', [discovery, pact]);
war(39, '最早接触惧亡者的星神，传说是「拥夜者」。它栖居的那颗恒星，恰好就是令惧亡者世世代代饱受辐射折磨的太阳。', [discovery, pact], { readingTitle: '母星太阳上的拥夜者' });
war(40, '惧亡者用活金属铸出神像，形貌取自祖先敬拜的神祇。这些尚未活动的躯壳，等着恒星上的意识入驻。', [pact, discovery]);
war(41, '在灵族流传下来的故事里，星光从遥远的太阳一直伸向神像。拥夜者沿着这座桥抵达，第一次有了能触碰地面的身体。', [discovery, pact]);
war(42, '拥夜者很快尝到了恒星给不了它的滋味。围在神像旁的惧亡者先是敬畏，继而惊恐。星神开始捕食赋予它肉身的人。', [discovery, pact]);
war(43, '萨雷克接见了自称信使的梅菲特兰。来客说，星神早年也曾败给古圣，如今愿与惧亡者一同复仇。这场旧仗只听他一方说过。星神私下叫他「欺诈者」。', [pact, deceit]);
war(44, '欺诈者许下两个诺言。分裂的王朝将重新服从一位君主，每个惧亡者都能摆脱早夭的命运。至于永生要用什么来换，他没告诉萨雷克。', [deceit, pact]);
war(45, '萨雷克把提议带回三执政议会。王朝间的内战还没停，古圣又封死了扩张的道路。议会争论了几个月，最后接受了星神的条件。', [king, furnace, pact]);
war(46, '宫廷占星师奥里坎向萨雷克提出警告。他预见王朝将重振声威，族人却会失去灵魂。萨雷克驳回了他的异议，轮到奥里坎接受转化时，他也没能拒绝。', [lex('Orikan#Necrontyr', '奥里坎 · 惧亡者时代'), furnace, pact]);
war(47, '惧亡者把亲手塑过形的星神奉上神坛。这些新神既能在战场上摧毁恒星，又声称有办法医治王朝无力根除的疾病。', [pact, discovery]);
war(48, '星神已经学会从活物身上取食。古圣治下有无数这样的猎物，替它们造出躯体的惧亡者同样可以充饥。', [discovery, pact]);
war(49, '萨雷克后来才看懂了这笔交易。只要他以沉默之王的名义下令，星神就能把整个种族一批批送到自己面前。', [king, furnace, pact], { readingDate: '生体转化 · 萨雷克的回顾' });
war(50, '哪怕明天就能战胜古圣，惧亡者的孩子依然会死在病榻上。欺诈者把解决办法摆在他们面前，舍弃血肉，换上一具不会衰老的身体。', [pact, furnace], { readingDate: '生体转化之前' });
war(51, '巨大的转化炉昼夜开动。惧亡者从一端进去，活金属铸成的死灵从另一端出来。有人自愿走向熔炉，也有整支王朝被强行押去。', [furnace, pact]);
war(52, '每次熔炉开动，都有生命能量从肉体里逸出。星神聚在炉口上方，吸食这股能量。转化的族人越多，星神就越强。', [furnace, pact]);
war(53, '萨雷克也走过了熔炉。困扰了他一生的衰弱和病痛消失了。隔着金属的眼睛，他看见星神仍在炉口上方进食。', [furnace, king, pact]);
war(54, '萨雷克还记得自己的名字，也认得自己的臣民。他终于明白新躯体里缺了什么。星神吞下了惧亡者的灵魂。', [furnace, pact]);
war(55, '从王座上的君主到队列里的士兵，谁也不必再为母星的辐射担心了。要让一名死灵彻底死去，得先把他的金属躯体毁到无法修复。', [furnace, pact]);
war(56, '王朝间的争执也停了。转化时写入心智的指令协议，能让萨雷克的一道命令传遍全军。过去要靠谈判和战争争取的服从，如今连最顽固的领主也无法拒绝。', [furnace, king, pact]);
war(57, '负责保留记忆和性情的精密装置，大多留给了贵族。普通士兵从熔炉里出来时，往往只剩下听懂命令、执行命令的能力。', [furnace, pact]);
war(58, '吞下惧亡者的生命之后，星神带着一支不会老去的军队重返战场。古圣又见到了昔日的敌手，这一回，时间帮不上古圣的忙了。', [breach, pact]);
war(59, '陵舰把一列列死灵战士送进古圣的领地。战舰身后，有些星系的太阳已经熄灭。星神能从根上毁掉一个世界赖以生存的光和热。', [breach]);
war(60, '幸存的古圣收缩防线，退往设防的星球。只要网道仍在手中，他们就能从别处调兵，避开正面迎击星神的代价。', [breach, gate]);
war(61, '星神「燃烧者」尼亚德拉扎斯把破开网道的办法教给了死灵。巨石之门一开，古圣用来调兵的密道成了敌军的进攻路线。', [gate, breach]);
war(62, '网道会察觉外来的破口，封闭受侵入的支路。穿过巨石之门的死灵必须赶在封闭之前抵达出口，走得慢了，整支部队都会困在里面。', [gate, breach]);
war(63, '大长眠期间，许多巨石之门被遗弃或遭灵族摧毁。等到墓穴里的军队苏醒，当年熟悉的道路已经断裂，另一些出口被灵族封了起来。', [gate, ending], { readingDate: '大长眠以后' });
war(64, '死灵没有能替舰队引路的灵能者。幸存的巨石之门哪怕只通往网道的一小段，也足以让一支远征军抄近路，绕到敌人身后。', [gate, breach], { readingDate: '战后的网道' });
war(65, '古圣的几处堡垒还在抵抗，堡垒外的星球已任由星神出入。古圣用许多个世代培育的种族，如今成了星神的食粮。', [harvest]);
war(66, '随着古圣退守，星神开始驱使各自的死灵部队互相厮杀。一座城市刚建起来，便可能毁在另一尊星神手里。', [harvest]);
war(67, '一轮轮收割过后，能供星神捕食的生命越来越少。饥饿的星神把目光投向了同类，胜者连败者身上的能量也一并吞下。', [harvest]);
war(68, '古圣在实验中选育出一批同亚空间联系格外紧密的生命。星神能让恒星熄灭，却很难抵挡这些生灵从另一个维度引来的力量。', [young, counter]);
war(69, '灵族、拉珊和克尼布都被列入了参战的年轻种族。关于克欧克出场的先后，另有记载将他们放在更晚的奴役者瘟疫期间。', [young, plague]);
war(70, '灵能攻击接连击穿星神的防线。死灵军队开始后退，古圣和年轻种族一度有望把失去的星系夺回来。', [counter]);
war(71, '年轻种族靠亚空间的力量作战。若能把它与现实隔开，灵能便失去了来路。数千万年后，卡迪亚的守军就在恐惧之眼旁见到了能压制亚空间活动的方尖碑。', [pylon, counter],
  { readingNote: '方尖碑的作用有专门记载。把卡迪亚的整片碑群归到星神当年的同一项工程，仍是旧稿的推断。' });
war(72, '把整个银河同亚空间隔开的设想终究没能实现。战场上出现了另一种敌人，它们借助灵能者的身体，从亚空间来到现实。', [plague, pylon]);
war(73, '年轻种族在战场上动用灵能，战死者的灵魂又涌入亚空间。灵魂之海越来越动荡，潜伏其中的捕食者循着响动而来。', [plague],
  { readingTitle: '灵魂之海里的捕食者', readingNote: '这里讲的是大战对亚空间的影响。仅凭这段记载，无法给混沌诸神排定诞生年代。' });
war(74, '第一批灵能者遭到寄生，身体变成了亚空间的入口。更多奴役者穿门而来，接管附近的活物，再去寻找下一个能充当门户的宿主。', [plague, lex('Enslaver#Biology', '奴役者 · 寄生与繁衍')]);
war(75, '一名灵能者落入奴役者之手，整支部队都可能倒戈。古圣赖以反攻的年轻种族尤其容易遭到侵袭。瘟疫顺着他们的据点蔓延，连后方也难以幸免。', [plague, lex('Enslaver#History', '奴役者 · 天堂之战末期')]);
war(76, '古圣一边应付后方的瘟疫，一边还要守住星神围攻的堡垒。防线终于崩溃，分散逃亡的古圣遭到死灵追击。他们统治银河的年代结束了。', [plague, uprising, lex('Old_Ones#Fate', '古圣 · 战后的去向')]);
war(77, '古圣还在抵抗时，萨雷克就想过推翻星神。他一直掌握着死灵全军的指令协议。决定何时发动叛乱的人，只有他自己。', [king, uprising]);
war(78, '星神忙于追击古圣的残部，又在争夺猎物时互相吞噬。等到最后一处防线陷落，获胜的星神也已疲惫不堪。萨雷克等到了机会。', [uprising, rebellion]);
war(79, '沉默之王启动指令协议。刚刚还在替星神围攻古圣堡垒的军队，接到命令，调转武器向昔日的主人开火。', [uprising, rebellion]);
war(80, '拥夜者以为秘术师们造出的超炮是献给自己的贡品。等到炮口转过来，它才知道这件武器真正的用途。', [rebellion, uprising],
  { readingTitle: '对准拥夜者的超炮' });
war(81, '死灵很难彻底杀死一尊星神，便把它击碎。碎片仍能扭曲周围的物质。死灵得想个办法，把它们一片片分开关押。', [uprising, lex('C%27tan_Shard#Overview', '星神碎片 · 残留的力量'), rebellion],
  { readingNote: '另有战记称索卡尔之门一役中，一尊星神被彻底消灭。碎裂是常见的结局，仍有例外。' });
war(82, '秘术师把星神碎片分别关进超立方迷宫。牢笼小得便于携带，内部却另有一片空间。后来，死灵领主甚至能把俘虏带上战场。', [lex('Tesseract_Labyrinth#History_of_use', '超立方迷宫 · 囚禁星神碎片'), uprising]);
war(83, '死灵摆脱了星神，随之而来的难题是怎样守住刚刚夺下的领地。两场大战耗去了数以百万计的战士，银河里还有古圣留下的军队。', [uprising, ending]);
war(84, '灵族熬过了奴役者瘟疫，手里还握有网道。再打一场争夺银河的战争，疲惫的死灵王朝未必是他们的对手。', [ending, sleep]);
war(85, '萨雷克把下一次开战的日子推到了灵族衰落之后。一代灵族的寿命已经极长，死灵的静滞墓穴却能等到整个帝国老去。', [ending, sleep]);
war(86, '沉默之王命人把幸存的城市改成陵寝。地底铺满静滞墓穴，军队依次入眠。等到重新出征的日子，地表上的世界早已换了主人。', [sleep, ending]);
war(87, '最后一道命令下达后，萨雷克销毁了控制族人的指令协议。臣民留在陵寝里，沉默之王独自离开了银河。', [lex('Szarekh#Exile', '萨雷克 · 流亡'), sleep, ending]);
war(88, '王朝入睡以后，构装体仍在墓穴中巡逻维修。六千万年足以让最精密的安排出错。有些世界遭到灵族袭击，有些毁于恒星耀斑。', [sleep, ending]);
war(89, '各个墓穴世界醒来的日子相隔很远。有些领主睁开眼时，邻近的王朝还在沉睡，领地上却已经住进了来自别处的殖民者。', [sleep, ending], { readingDate: '大长眠之后' });
for (let n = 51; n <= 57; n++) result[key(n)].readingDate = '生体转化时期';
for (let n = 74; n <= 76; n++) result[key(n)].readingDate = '天堂之战末期';
war(90, '哪怕只唤醒一支军队，也要先查明地底的设备能否安全运转。过早启动静滞舱，代价可能是整批战士再也醒不过来。', [sleep, ending], { readingTitle: '唤醒一支沉睡的军队', readingDate: '大长眠之后' });

// The next chapter moves back to Terra. Dates in the early surveys refer to
// different milestones: the first voyages, mass settlement and warp travel.
const terra = lex('Age_of_Terra#Overview', '泰拉时代 · 太阳系内的殖民地');
const drive = lex('Warp_drive#Human_Warp_Drives', '人类的亚空间引擎');
const knight = lex('Imperial_Knight#History', '帝国骑士 · 早期的拓荒机甲');
const stone = lex('Men_of_Stone', '石人 · 克里皮亚斯的记述（第 3 版规则书，第 278 页）');
const iron = lex('Men_of_Iron#History', '铁人 · 创造者与战争年代');
const ban = lex('Men_of_Iron#Effects_on_the_Imperium', '铁人 · 帝国的禁令');
const night = lex('Age_of_Strife#History', '纷争时代 · 星路断绝的经过');
const fall = lex('Fall_of_the_Aeldari_Empire#Birth_of_a_Dark_God', '灵族陨落 · 色孽的诞生');
const wars = lex('Unification_Wars#Prelude', '统一战争 · 战前的泰拉');
const marines = lex('Great_Crusade#The_Early_Crusade', '大远征 · 原体计划与星际战士军团');

war(91, '当死灵退入地底，幸存的灵族借着网道往来各地，逐渐建起横跨银河的帝国。翻开后世的帝国星图，在他们昔日的腹地能找到恐惧之眼。', [ending, fall], { readingDate: '大长眠开始后' });
war(92, '人类最早的航路都在太阳系以内。从地球出发，先后有人在火星和几颗外行星的卫星上定居。后来的帝国把人类的母星称为泰拉。', [terra], { readingDate: '泰拉时代' });
war(93, '第一艘离开太阳系的移民船是哪年启程的，帝国史官也说不准。能确定的是，在人类掌握亚空间航行以前，远航者已经试着去别的恒星附近定居。', [terra, drive], { readingDate: '泰拉时代末至科技时代初' });
war(94, '亚光速方舟抵达下一个星系时，掌舵的可能已经是出发者的后代。有人在船上出生，在船上老去，一生都没见过船舱外的陆地。', [drive, terra]);
war(95, '约在第 18 千年，人类学会了让飞船短暂跃入亚空间。后来，能辨认亚空间洋流的领航员登上舰桥，远行才渐渐有了可靠的航线。', [drive]);
war(96, '殖民船要装下几千名乘客，还得带齐建造第一批定居点的器械。到了目的地，连船本身也可以拆作建材。', [lex('Knight_World', '骑士世界 · 殖民船的去向')]);
war(97, '先遣船寻找适宜耕种的土地和富含矿藏的行星。许多后来由骑士家族统治的世界，最初出现在航图上，只因为那里能出产粮食或矿石。', [knight], { readingDate: '科技时代早期' });
war(98, '从泰拉出发的「长征」舰队要在星海中航行几十年。降落以后，殖民者拆掉了船，换来第一座聚居地，也拆掉了返乡的指望。', [knight]);
war(99, '在适合耕种的星球上，茂密的植被里可能藏着袭击人类的猛兽。有些星球上，连植物本身也足以致命。开辟农田成了需要武装保护的差事。', [knight]);
war(100, '殖民者从标准建造构型（STC）里找到了重型步行机甲的设计。驾驶员坐在装甲后面，平时清理土地、搬运建材，遇袭时转身就能保卫营地。', [knight]);
war(101, '拓荒队遇到袭击，总要指望那几个能驾驭巨大机甲的人赶来解围。定居者借用了古泰拉的一个旧称，叫他们「骑士」。', [knight]);
war(102, '驾驶员坐上机械王座，用心智操纵机甲。能够驾驭王座的家族渐渐有了自己的地盘，机甲和守卫领地的职责一起传给后代。', [knight]);
war(103, '链锯原本可以伐木，重炮也能用来碎石。随着越来越多的人依附在骑士的堡垒周围，开荒有人接手，机甲上的武器便专用于战争。', [knight]);
war(104, '亚空间风暴切断星际航路时，骑士家族还有自己的田地、工匠和武装。他们在漫长的隔绝中守住了领地，也成了当地世袭的领主。', [knight], { readingDate: '科技时代末至纷争时代' });
war(105, '商船终于能在一代人之内往返。矿业殖民地可以长期从别的星球买进粮食，相邻的世界也开始缔结贸易同盟。后来航路一断，最先耗尽口粮的就是这些依赖进口的地方。', [drive, night]);
war(106, '泰拉的守史者克里皮亚斯写过两群古人。他把最早的开拓者叫作「黄金人」，又说他们造出了更适合深空航行的「石人」。殖民地越建越远，石人也逐渐掌握了主导权。', [stone]);
war(107, '按泰拉流传下来的说法，石人为了开拓新世界，又造出了能独立思考的铁人。它们曾替人类打仗。叛乱过去许多个世纪，帝国仍把制造这类智能列为禁忌。', [iron, ban, stone], { readingTitle: '铁人的来历与帝国的禁令' });
war(108, '许多殖民地开始出现灵能者。有的聚居地很快发现，一名失去控制的灵能者就能让亚空间里的恶魔找到入口。星际航路中断后，各个世界只能自行应付。', [night], { readingDate: '科技时代末期' });
result['wh-110'] = {
  readingText: '铁人把武器转向了曾经效忠的人类。有的战争机器能吞掉整座城市，有的甚至能摧毁太阳。几个势力联手才击败铁人。连那些仍向人类效忠的铁人，也没能躲过随后的清算。',
  readingSources: [iron, night],
};
function draft(n, readingNote, ...readingSources) {
  result[key(n)] = { readingNote, readingSources };
}
draft(1, '「鼎盛」和「色孽正在孕育」分属灵族帝国的漫长统治与末期。约 M30 只宜用来找陨落前后的事件，不能据此给整个盛世定年。', ending, fall);
draft(3, '旧稿把先后写反了。亚空间风暴先切断人类殖民地的往来，旧夜由此开始。到灵族陨落前夕，泰拉的统一战争已经打响。', night, lex('Age_of_Strife#Terra', '纷争时代 · 泰拉与统一战争'));
draft(4, 'M15 前后的远航主要靠亚光速船。人类亚空间引擎的发明通常记在约 M18，所引年表也没有说这是一次「重发明」。', drive, terra);
draft(5, 'M15–M25 是科技时代的大致跨度。铁人倒戈发生在晚期，另有年表记作 M23。「硅基」指明了材料，所引记载只说它们是能思考的机器。', iron, ban);
draft(6, '五千年是从 M25 算到 M30 的约数。另一些记载把动乱的开端放在 M23。各地断航有先有后，不能用同一段年数推算每颗星球。', night, lex('Age_of_Strife#Terra', '纷争时代 · 泰拉'));
draft(7, '现有记载能追到帝皇在旧夜末期率军统一泰拉，找不到他此前在「永恒之殿」沉睡万年的依据。', wars, lex('M30', '第 30 千年 · 统一战争年表'));
draft(9, '帝皇用原体的基因种子培育星际战士，组建了二十支阿斯塔特军团。旧稿写作「星界军团」，会把他们和普通人类组成的军队混在一起。', marines,
  { title: 'Warhammer Community · 星际战士军团的规模', url: 'https://www.warhammer-community.com/en-gb/articles/c9qnghtw/how-big-is-a-space-marine-legion/' });

module.exports = result;
