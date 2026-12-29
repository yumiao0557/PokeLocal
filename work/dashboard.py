import sys,json,re,shutil,base64,time
from functools import lru_cache
from pathlib import Path
from datetime import datetime
ROOT=Path(__file__).resolve().parent.parent

from PySide6.QtCore import Qt,QProcess,QTimer,QSize,QSettings
from PySide6.QtGui import QImage,QFont,QIcon,QPainter,QPixmap,QColor,QPen
from PySide6.QtWidgets import (QCheckBox,QApplication,QMainWindow,QWidget,QFrame,QVBoxLayout,QHBoxLayout,QLabel,QPushButton,QComboBox,QPlainTextEdit,QLineEdit,QListWidget,QListWidgetItem,QTabWidget,QGridLayout,QSpinBox,QSplitter,QStackedWidget,QProgressBar,QScrollArea)
VERSION=json.loads((ROOT/'extension'/'manifest.json').read_text(encoding='utf-8-sig'))['version']
DEMO='--demo' in sys.argv
names=['进度','队伍/电脑','对战塔','地下通道','活动','消耗品']
english=['Progress','Team & PC','Battle Tower','Underground','Events','Consumables']
from datetime import timedelta
from zoneinfo import ZoneInfo
paris=ZoneInfo("Europe/Paris")
guide=json.loads((ROOT/'work'/'routes.json').read_text(encoding='utf8'))
def clockText(now,observed=None):
 now=now.astimezone(paris)
 def remaining(days,weekly=False):
  reset=(now+timedelta(days=days)).replace(hour=0,minute=0,second=0,microsecond=0)
  seconds=round(reset.timestamp()-now.timestamp())
  if weekly and observed and observed>now.timestamp()*1000:seconds=round(observed/1000-now.timestamp())
  return (f'{seconds//86400}d ' if seconds>=86400 else '')+f'{seconds//3600%24:02}:{seconds//60%60:02}:{seconds%60:02}'
 return f'Paris  {now:%a %H:%M:%S}     Daily  {remaining(1)}     Weekly  {remaining(7-now.weekday(),True)}'
css="""
QWidget{background:#101720;color:#e6edf4;font:14px 'Segoe UI';}
QToolTip{background-color:#edf6ff;color:#101720;border:1px solid #75c9ba;padding:6px}
QFrame#card{background:#18232e;border:1px solid #2c3b49;border-radius:12px}
QLabel{background:transparent}
QLabel#title{font:700 24px 'Segoe UI'}
QLabel#sub{color:#9bb0c2;font-size:13px}
QLabel#tag{color:#65e4c6;background:#183d3b;padding:7px 13px;border-radius:12px;font-weight:600}
QPushButton,QComboBox,QSpinBox,QLineEdit{background:#233343;border:1px solid #35495a;padding:8px 12px;border-radius:7px;font-weight:600}
QPushButton:hover{background:#32495d}
QPushButton#primary:enabled{background:#58dfbb;color:#0b2826;border-color:#58dfbb}
QPushButton#primary:hover{background:#8bf1d6}
QPushButton#stop:enabled{background:#662f40;color:#ffc1c4;border-color:#964757}
QPushButton:disabled,QComboBox:disabled,QSpinBox:disabled{color:#728493;background:#192630;border-color:#283742}
QPlainTextEdit,QListWidget{background:#151f2a;border:1px solid #293947;border-radius:9px;padding:7px;selection-background-color:#266b65}
QListWidget{outline:0}
QListWidget::item{padding:3px 7px;border-radius:6px;margin:1px}
QListWidget::item:selected{background:#1b4546;color:#75f1d4}
QListWidget::item:hover{background:#233847}
QTabWidget::pane{border:0}
QTabBar::tab{padding:9px 18px;color:#9eb2c5;border-bottom:2px solid #263442;font-weight:600}
QTabBar::tab:selected{color:#66e5c5;border-bottom:2px solid #66e5c5}
QScrollBar:vertical{background:#14202c;width:11px}
QScrollBar::handle:vertical{background:#415568;border-radius:5px;min-height:25px}
QScrollBar::add-line:vertical,QScrollBar::sub-line:vertical{height:0px}
"""
ART=ROOT/'assets'
species=json.loads((ART/'species.json').read_text(encoding='utf8')) if (ART/'species.json').exists() else {}
buttonArt={'Connect':'poke-ball','Start':'quick-ball','Stop':'red-card','Scan all six':'poke-radar','Inspect page':'zoom-lens','Ask local Qwen':65,'Click selected':'great-ball','Clear view':'escape-rope','Start Story':'town-map','Start Training':'rare-candy','Start Dailies':'master-ball'}
@lru_cache(maxsize=384)
def artwork(key,size):
 pic=QPixmap(str(ART/(str(key)+'.png')))
 if pic.isNull():pic=logo()
 if str(key).isdigit() and pic.hasAlphaChannel():
  from PySide6.QtGui import QRegion
  rect=QRegion(pic.mask()).boundingRect()
  if not rect.isEmpty():pic=pic.copy(rect)
 return pic.scaled(size,size,Qt.KeepAspectRatio,Qt.SmoothTransformation)
def portraitPixmap(item,size):
 key=item.get('id') or species.get(item.get('name'))
 if key and (ART/(str(key)+'.png')).exists():return artwork(key,size)
 if item.get('png'):
  pic=QPixmap()
  if pic.loadFromData(base64.b64decode(item['png']),'PNG'):return pic.scaled(size,size,Qt.KeepAspectRatio,Qt.SmoothTransformation)
 return artwork(species.get(item.get('name'),'poke-ball'),size)
def dailySummary(key,t,default):
 if key=='shiny':
  attempt=t.get('attempt')
  return (t.get('target') or 'Boss —')+'   ·   '+('Attempt '+str(attempt) if attempt else 'Attempts —')
 if key=='candy':
  floors=t.get('floors') or [t.get('floor'),None]
  return '     ·     '.join(f'Run {i+1}   Floor '+(str(n) if n is not None else '—') for i,n in enumerate(floors))
 if key=='boss':
  level='Rank '+t['rank'] if t.get('rank') else 'Lv. '+str(t.get('level') or '—')
  return (str(t['used'])+'/2 attacks' if t.get('used') is not None else '0 left' if t.get('done') else '—/2 attacks')+'   ·   '+level
 if key=='tower':
  end=t.get('end')
  if not end:return 'Weekly reset —'
  mins=max(0,int((end-time.time()*1000+59999)//60000))
  remaining=(str(mins//1440)+'d ' if mins>=1440 else '')+str(mins//60%24)+'h '+str(mins%60)+'m'
  return remaining+' left'+('   ·   '+str(t['alive'])+' alive' if t.get('alive') is not None else '')
 return default
def icon(key,size):
 pix=artwork(key,size)
 result=QIcon(pix);result.addPixmap(pix,QIcon.Disabled);return result
def badge(key,size):
 w=label();w.setFixedSize(size,size);w.setAlignment(Qt.AlignCenter);w.setPixmap(artwork(key,size));return w
def label(text='',style=''):
 w=QLabel(text);w.setObjectName(style);w.setTextFormat(Qt.PlainText);return w
def row(parent,frame=False):
 f=QFrame();f.setObjectName('card' if frame else '')
 h=QHBoxLayout(f);h.setContentsMargins(*((14,12,14,12) if frame else (0,0,0,0)));h.setSpacing(9);parent.addWidget(f);return h
def button(h,text,func,style=''):
 text=text.removeprefix('▶   ').removeprefix('■   ')
 b=QPushButton(text);b.setObjectName(style);b.clicked.connect(lambda:func())
 if text in buttonArt:
  size=30 if text=='Ask local Qwen' else 24
  b.setIcon(icon(buttonArt[text],size));b.setIconSize(QSize(size,size))
  if size==64:b.setStyleSheet('text-align:left;padding:4px 14px;font-size:15px')
 h.addWidget(b);return b
def output():
 t=QPlainTextEdit();t.setReadOnly(True);return t
def stamp(t):
 return datetime.fromisoformat(t).astimezone().strftime('%b %d   %H:%M:%S') if t else 'No scan yet'
def logo():
 p=QPixmap(44,44);p.fill(Qt.transparent);a=QPainter(p);a.setRenderHint(QPainter.Antialiasing)
 a.setPen(Qt.NoPen);a.setBrush(QColor('#59e0bc'));a.drawRoundedRect(1,1,42,42,12,12)
 a.setPen(QPen(QColor('#10272a'),3));a.drawEllipse(10,10,24,24);a.drawLine(9,22,35,22);a.drawEllipse(18,18,8,8);a.end();return p
class Window(QMainWindow):
 def __init__(self):
  super().__init__()
  self.setWindowTitle(f'PokeLocal {VERSION}  /  Dashboard'+('   DEMO' if DEMO else ''))
  self.setWindowIcon(QIcon(logo()));self.resize(1160,920);self.setMinimumSize(940,690)
  self.info={};self.report={};self.raw='';self.closing=False;self.buf=b'';self.connected=False
  base=QWidget();self.setCentralWidget(base);v=QVBoxLayout(base);v.setContentsMargins(22,18,22,18);v.setSpacing(6)
  h=row(v);pic=label();pic.setPixmap(logo());h.addWidget(pic);h.addWidget(label('PokeLocal','title'));h.addWidget(label('v'+VERSION,'sub'));self.clock=label(clockText(datetime.now(paris)),'sub');h.addWidget(self.clock);h.addStretch()
  h.addWidget(label('Trainer','sub'));self.trainer=QLineEdit();self.trainer.setPlaceholderText('Auto from Chrome');self.trainer.setFixedWidth(150);h.addWidget(self.trainer)
  self.link=label('Offline','tag');h.addWidget(self.link)
  self.connectBtn=button(h,'Connect',lambda:self.send('disconnect' if self.info.get('listening') else 'connect',trainer=self.trainer.text().strip()),'primary')
  self.hint=label('Click Connect, then select PokeLocal Bridge on the Chrome game tab.','sub');self.hint.setWordWrap(True);v.addWidget(self.hint)
  h=row(v,True)
  self.start=button(h,'▶   Start',lambda:self.send('auto',interval=self.interval.value()),'primary')
  self.start.setToolTip('Read the game immediately, then repeat at the selected interval. Handle routine prompts and enabled background tasks.')
  self.stop=button(h,'■   Stop',lambda:self.send('stop'),'stop')
  h.addWidget(label('Every','sub'))
  self.interval=QSpinBox();self.interval.setRange(1,86400);self.interval.setValue(10);self.interval.setSuffix(' s');self.interval.setFixedWidth(88);self.interval.setKeyboardTracking(False)
  self.interval.setToolTip('Seconds between checks. You can change this while running.');h.addWidget(self.interval)
  self.interval.valueChanged.connect(lambda n:self.send('interval',interval=n))
  h.addStretch();self.wallet={}
  for title,symbol in [('宝可梦币','₽'),('代币','代币'),('对战点数','BP'),('碎片','碎片')]:
   pic=label(symbol,'sub');pic.setToolTip(title);h.addWidget(pic)
   amount=label('—');amount.setStyleSheet('font-weight:600;color:#f3d79b');amount.setToolTip(title);h.addWidget(amount)
   self.wallet[title]=(pic,amount,symbol)
  h.addStretch();self.mode=label('Idle');h.addWidget(self.mode);self.stats=label('0 checks','sub');h.addWidget(self.stats)
  self.flags={};self.taskRows={};self.preferences={};self.dailyArt={}
  self.globalLabels={};self.berryBoxes={};self.berryLabels={}
  for k,title,pic in [('pension','培育屋',113),('underground','地下通道',50)]:
   h=row(v,True);h.setContentsMargins(8,2,8,2)
   h.addWidget(badge(pic,22));box=QCheckBox(title);box.setChecked(True);box.setEnabled(not DEMO)
   self.flags[k]=box;self.preferences[k]=True;h.addWidget(box)
   box.toggled.connect(lambda value,key=k:self.toggleTask(key,value))
   status=label('Waiting for game','sub');self.globalLabels[k]=status;h.addWidget(status)
   details=label('','sub');details.setWordWrap(True);h.addWidget(details,1)
   if k=='pension':self.daycare=details
   else:self.outings=details
  self.chapter=label('Waiting for live game data');self.chapter.setWordWrap(True);v.addWidget(self.chapter)
  split=QSplitter(Qt.Vertical);v.addWidget(split,1)
  self.tabs=QTabWidget();split.addWidget(self.tabs)
  def tab(title):
   f=QWidget();self.tabs.setIconSize(QSize(24,24));self.tabs.addTab(f,icon([133,'town-map','rare-candy',113,150,'poke-ball'][self.tabs.count()],24),title);l=QVBoxLayout(f);l.setContentsMargins(0,4,0,0);return l
  team=tab('Team + Dailies')
  self.teamData={};self.dexRows={};self.partyCards=[];self.itemLabels=[]
  self.tabs.currentChanged.connect(lambda idx:self.chapter.setVisible(idx!=0));self.chapter.hide()
  h=row(team);h.addWidget(label('Pokédex   /   图鉴'));self.dexTotal=label('','tag');h.addWidget(self.dexTotal);h.addStretch();self.partyTitle=label('Adventure','sub');h.addWidget(self.partyTitle);h.addStretch()
  self.saved=label('','sub');h.addWidget(self.saved)
  self.scan=button(h,'Refresh Team',lambda:self.send('teamRefresh'))
  scrollTeam=QScrollArea();scrollTeam.setFrameShape(QFrame.NoFrame);scrollTeam.setWidgetResizable(True);scrollTeam.setHorizontalScrollBarPolicy(Qt.ScrollBarAlwaysOff)
  team.addWidget(scrollTeam,1);body=QWidget();scrollTeam.setWidget(body)
  overview=QVBoxLayout(body);overview.setContentsMargins(0,0,4,0);overview.setSpacing(4)
  pane=QHBoxLayout();overview.addLayout(pane,1);body.setMinimumHeight(330)
  dex=QFrame();dex.setObjectName('card');pane.addWidget(dex,5)
  grid=QGridLayout(dex);grid.setHorizontalSpacing(9);grid.setVerticalSpacing(1);grid.setContentsMargins(7,3,7,3)
  for col,title in enumerate(['Region','Caught','Progress','Badges']):
   heading=label(title,'sub');heading.setFixedHeight(22);grid.addWidget(heading,0,col)
  for j,(name,color) in enumerate(zip(['关都','城都','丰缘','神奥','合众','卡洛斯'],['#ff777e','#f4c05e','#64deb0','#889ffc','#acbaca','#ef88c1']),1):
   grid.addWidget(label(name),j,0)
   count=label('—');count.setMinimumWidth(65);grid.addWidget(count,j,1)
   bar=QProgressBar();bar.setTextVisible(False);bar.setFixedHeight(9);bar.setMinimumWidth(70)
   bar.setStyleSheet('QProgressBar{background:#304151;border:none;border-radius:4px}QProgressBar::chunk{background:'+color+';border-radius:4px}')
   grid.addWidget(bar,j,2)
   holder=QWidget();holder.setStyleSheet('background:transparent');strip=QHBoxLayout(holder);strip.setContentsMargins(0,0,0,0);strip.setSpacing(2);grid.addWidget(holder,j,3);badges=[]
   for i in range(8):
    art=label('·');art.setFixedSize(17,17);art.setAlignment(Qt.AlignCenter);strip.addWidget(art);badges.append(art)
   self.dexRows[name]=(count,bar,badges)
  grid.setColumnStretch(2,1)
  for r in range(1,7):grid.setRowStretch(r,1)
  party=QGridLayout();party.setSpacing(6);pane.addLayout(party,5)
  for i in range(6):
   card=QFrame();card.setObjectName('card');stack=QVBoxLayout(card);stack.setContentsMargins(4,4,4,4);stack.setSpacing(1)
   art=badge('poke-ball',42);stack.addWidget(art,0,Qt.AlignCenter)
   rowName=label('—');rowName.setAlignment(Qt.AlignCenter);stack.addWidget(rowName)
   lv=label('','sub');lv.setAlignment(Qt.AlignCenter);lv.setStyleSheet('color:#63dfbf;font-weight:600');stack.addWidget(lv)
   party.addWidget(card,i//3,i%3);self.partyCards.append((art,rowName,lv))
  inventory=QFrame();inventory.setObjectName('card');overview.addWidget(inventory)
  inventory.setMinimumHeight(66);self.bagGrid=QGridLayout(inventory);self.bagGrid.setContentsMargins(9,6,9,6);self.bagGrid.setSpacing(5)
  self.bagGrid.addWidget(label('消耗品','sub'),0,0,2,1)
  jobs=tab('Story Progression')
  h=row(jobs,True);self.storyArt=badge(25,74);h.addWidget(self.storyArt);h.addWidget(label('Story progression'));h.addStretch()
  self.region=QComboBox()
  for en,cn in zip(['Kanto','Johto','Hoenn','Sinnoh','Unova','Kalos'],['关都','城都','丰缘','神奥','合众','卡洛斯']):self.region.addItem(en+'  /  '+cn,cn)
  self.region.setIconSize(QSize(30,30))
  for num,key in enumerate([1,155,258,390,495,656]):self.region.setItemIcon(num,icon(key,30))
  self.region.setCurrentIndex(0);self.region.setMinimumWidth(175);h.addWidget(self.region)
  self.story=button(h,'▶   Start Story',lambda:self.send('story',region=self.region.currentData(),queue=self.queue.isChecked()),'primary')
  self.queue=QCheckBox('Queue next regions   ·   Verify each transition with local Qwen');jobs.addWidget(self.queue)
  self.champs=label('','sub');jobs.addWidget(self.champs)
  self.route=label('','tag');jobs.addWidget(self.route)
  self.region.currentIndexChanged.connect(self.refreshRoute);self.queue.toggled.connect(self.refreshRoute);self.refreshRoute()
  self.storyNote=label('Starts at the first unfinished chapter. Skips replays and stops at locked regions.','sub');self.storyNote.setWordWrap(True);jobs.addWidget(self.storyNote)
  jobs.addWidget(label('Open 进度 or battle first. Story runs separately from Start. Use Stop to end it.','sub'))
  jobs.addStretch()
  training=tab('Level 100')
  h=row(training,True);h.addWidget(badge(6,54));h.addWidget(label('Kanto League   /   关都 10–14'));h.addStretch();h.addWidget(label('PC priority','sub'))
  self.settings=QSettings(str(ROOT/'work'/'preferences.ini'),QSettings.IniFormat)
  self.priority=QComboBox();self.priority.setMinimumWidth(172)
  for key,title in [('能力','Ability'),('等级','Level'),('等阶','Rank'),('稀有度','Rarity')]:
   self.priority.addItem(key+' ↓   /   '+title,key)
  self.priority.setCurrentIndex(max(0,self.priority.findData(self.settings.value('training/sort','能力'))))
  self.priority.currentIndexChanged.connect(lambda _:self.settings.setValue('training/sort',self.priority.currentData()))
  self.priority.setToolTip('Highest first. Stop training to change priority.');h.addWidget(self.priority)
  self.train=button(h,'▶   Start Training',lambda:self.send('training',priority=self.priority.currentData(),buddy=self.buddy.isChecked(),keep=[j for j,b in enumerate(self.pins) if b.isChecked()]),'primary')
  training.addWidget(label('Replace Lv.100 slots in order with the highest-ranked eligible PC Pokémon. Check Keep to protect a slot.','sub'))
  self.buddy=QCheckBox('Auto Buddy   ·   Highest party level below 100   /   伙伴');self.buddy.setChecked(True);training.addWidget(self.buddy)
  grid=QGridLayout();training.addLayout(grid,1);self.pins=[];self.trainees=[];self.portraits=[]
  for j in range(6):
   box=QFrame();box.setObjectName('card');line=QHBoxLayout(box);line.addWidget(label(str(j+1).zfill(2),'sub'))
   art=badge('poke-ball',50);line.addWidget(art);self.portraits.append(art)
   mon=label('Waiting for party');line.addWidget(mon,1);pin=QCheckBox('Keep');line.addWidget(pin);grid.addWidget(box,j//2,j%2)
   self.pins.append(pin);self.trainees.append(mon)
  self.trainNote=label('Start from 进度, Team/PC or a Kanto League battle. Clear PC search and filters first.','sub')
  self.trainNote.setWordWrap(True);training.addWidget(self.trainNote)
  daily=overview
  weekly=tab('Weekly Tasks')
  self.weekNote=label('对战塔   ·   Start Weeklies schedules the Tower for the final 24 hours.');weekly.addWidget(self.weekNote)
  h=row(daily);h.addWidget(badge(113,38));h.addWidget(label('Daily tasks'));h.addStretch()
  self.refreshDaily=button(h,'Refresh details',lambda:self.send('availability'))
  self.refreshDaily.setToolTip('Read event teams and Tower status, then return to the current screen.')
  self.follow=QCheckBox('Continue Story');h.addWidget(self.follow)
  self.follow.setToolTip('Use the region and queue selected in Story Progression')
  self.daily=button(h,'Start Dailies',lambda:self.runQueue(),'primary')
  self.weekly=button(row(weekly),'Start Weeklies',lambda:self.send('weekly'),'primary')
  layout=daily
  for k,title,desc in [('shiny','异色团体战','Reroll a duplicate once'),('candy','糖果工厂','Optimize and challenge'),('boss','宝可方块首领','Optimize before each attack'),('tower','对战塔','Final 24 hours of the week')]:
   h=row(weekly if k=='tower' else layout,True);h.setContentsMargins(10,1,10,1);h.setSpacing(6)
   box=QCheckBox(title);box.setChecked(True);box.setFixedWidth(134);h.addWidget(box)
   self.flags[k]=box;self.preferences[k]=True
   box.toggled.connect(lambda value,key=k:self.toggleTask(key,value))
   box.setToolTip(desc)
   enemy=badge({'shiny':'master-ball','candy':'rare-candy','boss':279,'tower':'vs-seeker','pension':113,'underground':50}[k],34)
   h.addWidget(enemy)
   band=QWidget();band.setStyleSheet('background:transparent');band.setFixedWidth(367)
   line=QHBoxLayout(band);line.setContentsMargins(0,0,0,0);line.setSpacing(3);h.addWidget(band)
   descLabel=label(desc,'sub');descLabel.setFixedWidth(355);line.addWidget(descLabel)
   faces=[]
   line.addStretch()
   self.dailyArt[k]=(enemy,faces,desc,enemy.pixmap(),title)
   bar=QProgressBar();bar.setRange(0,100);bar.setTextVisible(False);bar.setFixedHeight(9);bar.setMinimumWidth(90);h.addWidget(bar,1)
   state=label('Waiting for game','sub');state.setFixedWidth(145);h.addWidget(state)
   self.taskRows[k]=(bar,state,descLabel)
  weekly.addStretch()
  self.dailyNote=label('Background tasks also run during Start, Story and Level 100.','sub');self.dailyNote.setWordWrap(True);self.dailyNote.hide()
  self.tabs.currentChanged.connect(lambda index:self.checkTasks() if index==3 else None)
  legendary=tab('Legendary Catch')
  h=row(legendary,True);self.countCaught=label('Waiting for PC','tag');h.addWidget(self.countCaught)
  self.rescan=button(h,'Refresh PC',lambda:self.send('collection'));h.addStretch()
  self.comp=QComboBox();self.comp.addItems(['My team','Suggested team']);h.addWidget(self.comp)
  self.raidPreset=QComboBox();self.returnPreset=QComboBox()
  for title,widget,default in [('Raid',self.raidPreset,2),('Return',self.returnPreset,1)]:
   h.addWidget(label(title,'sub'));h.addWidget(widget)
   widget.addItems(['Original','1','2','3','4','5']);widget.setCurrentIndex(default)
  self.comp.currentIndexChanged.connect(lambda _:self.updateUI())
  self.raid=button(h,'Start Raid',self.startRaid,'primary')
  h=row(legendary);h.addWidget(label('After capture','sub'))
  self.afterRaid=QComboBox();self.afterRaid.addItems(['Exit raid and start Level 100','Stop after this catch','Continue to next uncaught']);self.afterRaid.setCurrentIndex(1);h.addWidget(self.afterRaid)
  self.afterRaid.setToolTip('Continue only moves forward from your selected target. Earlier skipped targets stay skipped. Stop returns to your configured preset.')
  self.exitTrain=button(h,'Exit now → Level 100',lambda:self.send('exitTrain'));self.exitTrain.hide()
  self.huntNote=label('Retries the selected target until caught or stopped.','sub');self.huntNote.setWordWrap(True);h.addWidget(self.huntNote,1)
  legendary.addWidget(label('Route order      /      Region and encounter      /      Target      /      Suggested lineup in lead order','sub'))
  h=row(legendary,True)
  self.raidCore=[];self.raidIssues={}
  self.raidWarning=label('');self.raidWarning.setStyleSheet('color:#ff928b');self.raidWarning.setWordWrap(True);legendary.addWidget(self.raidWarning)
  self.coreTitle=label('Raid prep · 0/4','tag');h.addWidget(self.coreTitle)
  self.coreDetails=label('Refresh PC to check the opening raid team.','sub');self.coreDetails.setWordWrap(True);h.addWidget(self.coreDetails,1)
  self.coreTrain=button(h,'Train raid team to Lv.100',self.trainCore,'primary')
  self.coreTrain.setToolTip('Kanto League loop · replaces unpinned teammates, even below Lv.100. Uses Keep and Auto Buddy from Level 100. Normal forms only.')
  self.pcStamp='PC not scanned';self.raidAttempt=0;self.raidVitals={}
  self.queuePreview=label('','sub');self.queuePreview.setWordWrap(True);legendary.addWidget(self.queuePreview)
  self.targets=QListWidget();self.caught=set();legendary.addWidget(self.targets,1)
  for t in guide['route']:
   wave='Final' if t['wave']==10 else 'Wave '+str(t['wave'])
   kind='Roaming' if t['kind']=='roam' else 'Zone'
   item=QListWidgetItem(icon(t['id'],96),f"{t['step']:02}    {wave}    {t['region']}   {kind}     {t['name']}       ·       "+' / '.join(t['team']))
   self.targets.addItem(item)
  self.targets.setIconSize(QSize(34,34));self.targets.setCurrentRow(0)
  self.afterRaid.currentIndexChanged.connect(lambda _:self.updateUI())
  self.targets.currentRowChanged.connect(lambda _:self.updateUI())
  self.activity=QTabWidget();self.log=output();self.news=output()
  for widget,title in [(self.log,'Session activity'),(self.news,'Game notifications')]:
   widget.setMaximumBlockCount(300);self.activity.addTab(widget,title)
  clear=QPushButton('Clear view');clear.clicked.connect(lambda:self.activity.currentWidget().clear());clear.setFixedSize(96,34);self.activity.setCornerWidget(clear)
  split.addWidget(self.activity);split.setSizes([575,104])
  self.proc=QProcess(self);self.proc.setWorkingDirectory(str(ROOT))
  self.proc.readyReadStandardOutput.connect(self.receive)
  self.proc.readyReadStandardError.connect(lambda:self.note(bytes(self.proc.readAllStandardError()).decode('utf8','replace')[-400:]))
  self.proc.finished.connect(self.exited);self.proc.errorOccurred.connect(lambda:self.note(self.proc.errorString()))
  if not DEMO and '--no-connect' not in sys.argv:self.proc.started.connect(lambda:self.send('connect',trainer=''))
  self.proc.start(shutil.which('node') or 'node',['work/bridge.mjs','--desktop']+(['--demo'] if DEMO else []))
  self.updateUI()
  self.towerClock=QTimer(self);self.towerClock.timeout.connect(self.refreshClock);self.towerClock.start(1000)
  self.note('Turn on PokeLocal Bridge in your signed-in game tab. Trainer ID will fill automatically.')
 def refreshRoute(self,*args):
  i=self.region.currentIndex()
  self.champs.setText('League priorities    '+'   ·   '.join(guide['league'][self.region.currentData()])+'    /    Auto evolve when free')
  self.storyArt.setPixmap(artwork([25,249,384,448,643,716][i],74))
  end=self.region.count() if self.queue.isChecked() else i+1
  self.route.setText('   →   '.join(self.region.itemText(j).split(' ')[0] for j in range(i,end)))
 def note(self,s):
  self.log.appendPlainText(datetime.now().strftime('%H:%M:%S')+'    '+s)
 displayScale=1
 def px(self,n):
  return round(n*self.displayScale)
 def resizeEvent(self,event):
  super().resizeEvent(event)
  if not hasattr(self,'targets'):return
  factor=round(max(1,min(1.7,self.width()/1140,self.height()/820)),2)
  if factor==self.displayScale:return
  self.displayScale=factor
  self.targets.setIconSize(QSize(self.px(34),self.px(34)))
  self.targets.doItemsLayout()
  for art in self.portraits:
   art.setScaledContents(True);art.setFixedSize(self.px(50),self.px(50))
  for pic,amount,symbol in self.wallet.values():
   pic.setScaledContents(True);pic.setFixedSize(max(pic.fontMetrics().horizontalAdvance(symbol)+3,self.px(21)),self.px(21))
  self.renderTeam({})
 def renderTeam(self,data):
  if data.get('trainer'):
   if data['trainer']!=''.join(self.trainer.text().split()):return
   if self.teamData.get('trainer')!=data['trainer']:self.teamData={}
   self.saved.setText(data.get('source','Game')+'   ·   '+datetime.now().strftime('%H:%M:%S'))
  if data.get('fallback'):
   data=dict(data)
   for k in ['regions','items','party']:
    if not data.get(k):continue
    old=self.teamData.get(k,[])
    if k=='party':
     data[k]=[{**(old[j] if j<len(old) and old[j].get('name')==m['name'] else {}),**m} for j,m in enumerate(data[k])]
    else:
     existing={m.get('name'):m for m in old}
     data[k]=[{**existing.get(m.get('name'),{}),**m} for m in data[k]]
  self.teamData.update({k:v for k,v in data.items() if v and k not in ('underground','fallback')})
  dex={r['name']:r for r in self.teamData.get('regions',[]) if r.get('name')}
  caught=total=0
  for name,(count,bar,badges) in self.dexRows.items():
   r=dex.get(name,{})
   x,y=r.get('caught'),r.get('total')
   known=x is not None and bool(y)
   count.setText(f'{x}/{y}' if known else '—')
   bar.setRange(0,y if known else 1);bar.setValue(x if known else 0)
   bar.setToolTip(f'{100*x/y:.1f}%' if known else 'Not read yet')
   if known:caught+=x;total+=y
   pic=QPixmap()
   if r.get('strip'):pic.loadFromData(base64.b64decode(r['strip']),'PNG')
   flags=r.get('owned',[])
   for i,art in enumerate(badges):
    art.setFixedSize(self.px(17),self.px(17))
    owned=flags[i] if i<len(flags) else None
    art.setToolTip(f'{name}  ·  {i+1}  ·  '+('Earned' if owned else 'Not earned' if owned is False else 'Refresh Team'))
    art.clear()
    if owned is None:art.setText(str(i+1));art.setStyleSheet('color:#63778a');continue
    if pic.isNull():
     art.setText(str(i+1));art.setStyleSheet('border-radius:10px;background:'+('#238b76' if owned else '#435160'))
    else:
     tile=pic.copy(i*16,0,16,16)
     if not owned:
      image=tile.toImage();gray=image.convertToFormat(QImage.Format_Grayscale8).convertToFormat(QImage.Format_ARGB32)
      gray.setAlphaChannel(image.convertToFormat(QImage.Format_Alpha8));tile=QPixmap.fromImage(gray)
     art.setStyleSheet('');art.setPixmap(tile.scaled(self.px(17),self.px(17),Qt.KeepAspectRatio,Qt.FastTransformation))
  self.dexTotal.setText(self.teamData.get('dex') or (f'{caught} / {total} regional' if total else '—'))
  self.drawParty(self.teamData.get('party',[]))
  self.drawItems()
 def drawParty(self,mons):
  for i,(art,title,level) in enumerate(self.partyCards):
   m=mons[i] if i<len(mons) else {}
   name=m.get('name') or ('#'+str(m['id']) if m.get('id') else '—');short=re.split(r'\s*[（(]',name)[0]
   key=species.get(name,species.get(short))
   art.setFixedSize(self.px(42),self.px(42))
   art.setPixmap(artwork(key,self.px(42)) if key and (ART/f'{key}.png').exists() and (not m.get('id') or m.get('id')==key) else portraitPixmap(m,self.px(42)))
   title.setText(('★ ' if m.get('shiny') else '')+short);title.setToolTip(name)
   level.setText(('♥  ' if m.get('buddy') else '')+'Lv. '+str(m['level']) if m.get('level') else '')
 def drawItems(self):
  items=self.teamData.get('items',[])
  self.berryBoxes.clear()
  while len(self.itemLabels)<len(items):
   i=len(self.itemLabels);cell=QWidget();cell.setStyleSheet('background:transparent');h=QHBoxLayout(cell);h.setContentsMargins(0,0,0,0);h.setSpacing(4)
   pic=badge('poke-ball',23);name=QCheckBox();h.addWidget(name);h.addWidget(pic);name.toggled.connect(lambda value,b=name:self.toggleTask(b.property('key'),value));qty=label();h.addWidget(qty);h.addStretch()
   self.bagGrid.addWidget(cell,i//6,1+i%6);self.itemLabels.append((cell,pic,name,qty))
  for i,(cell,pic,name,qty) in enumerate(self.itemLabels):
   cell.setVisible(i<len(items))
   if i>=len(items):continue
   pic.setFixedSize(self.px(23),self.px(23))
   item=items[i];pic.setVisible(bool(item.get('png')))
   if item.get('png'):pic.setPixmap(portraitPixmap(item,self.px(23)))
   key='berry:'+item['berry'] if item.get('berry') else ''
   name.setStyleSheet('QCheckBox{background:transparent;spacing:4px} QCheckBox::indicator:unchecked{border:1px solid #7892a7;border-radius:3px;background:#13212e} QCheckBox::indicator:checked{background:#58dfbb;border-radius:3px;border:1px solid #58dfbb}')
   if key and item.get('png'):
    name.setIcon(QIcon(portraitPixmap(item,self.px(23))));name.setIconSize(QSize(self.px(23),self.px(23)));pic.hide()
   name.setVisible(bool(key));name.setProperty('key',key)
   if key:self.berryBoxes[key]=name
   name.blockSignals(True);name.setChecked(bool(self.preferences.get(key)));name.blockSignals(False)
   name.setEnabled(bool(self.info.get('verified')) and not DEMO)
   qty.setText(str(item.get('stock','')));qty.setStyleSheet('color:#63dfbf' if item.get('timer') else '')
   cell.setToolTip((item.get('name') or '')+'   '+(item.get('timer') or '')+(' · Use two if inactive, then one below 1 h' if key else ''))
 def renderDaycare(self):
  t=self.info.get('daily',{}).get('tasks',{}).get('pension',{}) if self.info.get('verified') else {}
  mons=' · '.join(m['name']+' Lv.'+str(m.get('level','?')) for m in t.get('residents',[]))
  eggs=[]
  for egg in t.get('eggs',[]):
   names=' / '.join(m.get('name') or '#'+str(m.get('id')) for m in egg.get('hints',[])) or 'Unknown'
   timer=egg.get('timer','')
   if egg.get('ready'):timer='Ready'
   elif egg.get('end'):
    sec=max(0,int(egg['end']/1000-time.time()))
    timer=f'{sec//3600}:{sec//60%60:02}:{sec%60:02}' if sec else 'Checking'
   eggs.append(names+' '+timer)
  self.daycare.setText('寄放中   '+(mons or '—')+'  '+t.get('warning','')+'      |      孵化器   '+(' · '.join(eggs) or '—'))
 def renderGlobal(self,d,ok):
  for k,w in self.globalLabels.items():
   t=d.get('tasks',{}).get(k,{}) if ok else {}
   box=self.flags[k];locked=t.get('locked')
   box.blockSignals(True);box.setChecked(bool(self.preferences[k] and not locked));box.blockSignals(False)
   box.setEnabled(not DEMO and not locked)
   box.setStyleSheet('background:transparent;color:'+('#ff777e' if locked else '#63dfbf'))
   w.setText('Locked · 未解锁' if locked else t.get('text','Not checked' if ok else 'Waiting for game'))
   w.setToolTip(locked or ' · '.join(t.get('names',[])))
  ug=d.get('tasks',{}).get('underground',{}) if ok else {}
  teams=ug.get('lineup',[]) if not ug.get('locked') else []
  if teams:
   floors=[]
   for m in teams:
    floor=('第'+str(m['floor'])+'层' if m.get('floor') else 'Out') if m.get('out') else 'At base'
    floors.append('#'+str(m['number'])+'  '+m['name']+'  '+floor)
   self.outings.setText('探险    '+'      ·      '.join(floors))
  self.outings.setVisible(True)
  if not teams:self.outings.clear()
  self.renderDaycare()
  for k,b in self.berryBoxes.items():b.setEnabled(ok and not DEMO)
  kind=d.get('activeKind')
  event=d.get('tasks',{}).get(kind,{}) if ok and kind in ('shiny','candy') else {}
  self.partyTitle.setText({'shiny':'异色团体战','candy':'糖果工厂'}.get(kind,'Adventure') if event.get('team') else 'Adventure')
  self.drawParty(event.get('team') or self.teamData.get('party',[]))
 def trainCore(self):
  keep=[j for j,b in enumerate(self.pins) if b.isChecked()]
  if len(keep)==6:
   self.huntNote.setText('Unpin a slot in Level 100 first.');return
  self.send('raidTrain',keep=keep,priority=self.priority.currentData(),buddy=self.buddy.isChecked())
 def renderCore(self):
  rows=self.raidCore
  done=sum(m['level']==100 for m in rows)
  self.coreTitle.setText('✓ Ready · 4/4' if done==4 else f'Raid prep · {done}/4')
  self.coreDetails.setText('    ·    '.join(m['name']+' '+('Missing' if not m['level'] else 'Lv.'+str(m['level'])+(' (busy)' if m['busy'] else '')) for m in rows) or 'Refresh PC to check the opening raid team.')
  self.coreTrain.setVisible(done!=4)
 def startRaid(self):
  row=self.targets.currentRow()
  if row<0:return
  t=guide['route'][row]
  self.huntNote.setText('Checking PC · '+t['name'])
  mode=['train','exit','continue'][self.afterRaid.currentIndex()]
  keep=[j for j,b in enumerate(self.pins) if b.isChecked()]
  if mode=='train' and len(keep)==6:
   self.huntNote.setText('Unpin a slot in Level 100 before starting.');return
  self.send('hunt',id=t['id'],afterRaid=mode,keep=keep,priority=self.priority.currentData(),buddy=self.buddy.isChecked(),suggested=self.comp.currentIndex()==1,raidPreset=self.raidPreset.currentIndex(),returnPreset=self.returnPreset.currentIndex())
 def updateQueuePreview(self):
  index=self.targets.currentRow()
  parts=[self.pcStamp]
  if index>=0:
   target=guide['route'][index]
   parts.append(f"{target['step']:02}  {target['name']}")
   if self.info.get('task')=='hunt':
    parts.append(f'Attempt {self.raidAttempt}' if self.raidAttempt else 'Preparing')
    for key,title in [('hp','HP'),('rage','Rage')]:
     value=self.raidVitals.get(key)
     if value is not None:parts.append(f'{title} {value:g}%')
   if self.afterRaid.currentIndex()==2:
    upcoming=[t['name'] for t in guide['route'][index+1:] if t['id'] not in self.caught]
    if self.pcStamp.startswith('PC checked'):
     parts.append('Next  '+' → '.join(upcoming[:3]) if upcoming else 'End of route')
    else:parts.append('Queue pending PC check')
   else:parts.append('Then Level 100' if self.afterRaid.currentIndex()==0 else 'Stop after catch')
  self.queuePreview.setText('   ·   '.join(parts))
 def markCaught(self,ids):
  self.caught=set(ids)
  self.countCaught.setText(f'{len(ids)} / {len(guide["route"])} caught')
  current=self.targets.currentRow()
  start=current if current>=0 else getattr(self,'raidCursor',0)
  first=None
  for i,t in enumerate(guide['route']):
   item=self.targets.item(i);done=t['id'] in self.caught
   item.setFlags(Qt.NoItemFlags if done else Qt.ItemIsEnabled|Qt.ItemIsSelectable)
   item.setForeground(QColor('#718193' if done else '#e6edf4'))
   if i>=start and not done and first is None:first=i
  self.raidCursor=first if first is not None else len(guide['route'])
  if current!=self.raidCursor:self.targets.setCurrentRow(first if first is not None else -1)
 def runQueue(self):
  self.send('daily',continueStory=self.follow.isChecked(),region=self.region.currentData(),queue=self.queue.isChecked())
 def refreshClock(self):
  self.renderDaycare()
  self.clock.setText(clockText(datetime.now(paris),self.info.get('daily',{}).get('tasks',{}).get('tower',{}).get('end')))
  t=self.info.get('daily',{}).get('tasks',{}).get('tower',{})
  if self.info.get('verified') and t.get('end') and not t.get('locked'):
   desc=self.taskRows['tower'][2];desc.setText(dailySummary('tower',t,''))
   color='#ff777e' if not t.get('done') and 0<t['end']-time.time()*1000<86400000 else '#63dfbf'
   desc.setStyleSheet('color:'+color)
 def checkTasks(self):
  if self.refreshDaily.isEnabled() and self.info.get('verified'):self.send('availability')
 def toggleTask(self,key,value):
  self.preferences[key]=value
  self.send('fruit' if key.startswith('berry:') and value else 'flags');self.updateUI()
 def send(self,op,**data):
  if op in ('stop','quit','disconnect','connect'):
   for key,b in self.berryBoxes.items():
    self.preferences[key]=False
    b.blockSignals(True);b.setChecked(False);b.blockSignals(False)
  if op in ('connect','disconnect'):
   for pic,amount,symbol in self.wallet.values():pic.setText(symbol);amount.setText('—')
  if op=='connect':
   if self.trainer.text().strip() and not re.fullmatch(r'[^#]{1,40}#\d{1,12}', self.trainer.text().strip()):
    self.note('Enter the trainer name and #number shown in the game.');return
   self.pcStamp='Checking PC…';self.raidCore=[];self.raidIssues={};self.renderCore()
   self.news.clear();self.markCaught([]);self.countCaught.setText('Checking PC…')
  if op=='disconnect':self.trainer.clear()
  if self.proc.state()!=QProcess.NotRunning:self.proc.write((json.dumps(dict(op=op,flags=self.preferences,**data))+'\n').encode())
 def detected(self,account):
   self.trainer.setText(account)
   self.raidKey='raid/last-'+account.encode().hex()
   saved=self.settings.value(self.raidKey,'')
   self.raidCursor=next((i for i,t in enumerate(guide['route']) if str(t['id'])==str(saved)),0)
   self.targets.setCurrentRow(self.raidCursor)
   if getattr(self,'lastTrainer',account)!=account:self.preferences=dict.fromkeys(self.flags,True)
   self.lastTrainer=account
   if self.teamData.get('trainer')!=account:self.teamData={};self.renderTeam({});self.saved.setText('Waiting for game')

 def receive(self):
  self.buf+=bytes(self.proc.readAllStandardOutput())
  while b'\n' in self.buf:
   raw,self.buf=self.buf.split(b'\n',1)
   try:d=json.loads(raw)
   except ValueError:continue
   refresh=False
   if 'info' in d:
    refresh=not self.info.get('verified') and d['info'].get('verified') and self.tabs.currentIndex()==3
    self.info=d['info']
   if 'detectedTrainer' in d:
    self.detected(d['detectedTrainer'])
    self.send('flags')
   if 'raidIssues' in d:self.raidIssues=d['raidIssues']
   if 'raidCore' in d:self.raidCore=d['raidCore'];self.renderCore()
   if 'detectedTrainer' in d:
    self.detected(d['detectedTrainer'])
    self.send('flags')
   if d.get('bridgeLost'):
    self.trainer.setText(d.get('manualTrainer',''))
    for key in list(self.preferences):
     if key.startswith('berry:'):self.preferences[key]=False
    self.teamData={};self.renderTeam({});self.saved.setText('Waiting for game')
    for pic,amount,symbol in self.wallet.values():pic.setText(symbol);amount.setText('—')
    self.pcStamp='Disconnected';self.raidCore=[];self.raidIssues={};self.renderCore()
    self.markCaught([]);self.countCaught.setText('Waiting for PC')
    self.news.clear();self.huntNote.setText('Reconnect and start the raid when ready.')
   if 'pcError' in d:
    self.pcStamp='PC unavailable · Refresh PC'
    self.countCaught.setText('Scan failed');self.huntNote.setText(d['pcError'])
   if 'caught' in d:
    self.pcStamp='PC checked '+datetime.now().strftime('%H:%M:%S')
    self.markCaught(d['caught'])
   if 'raidVitals' in d:self.raidVitals=d['raidVitals']
   if 'raidAttempt' in d:self.raidAttempt=d['raidAttempt']
   if 'hunt' in d:self.huntNote.setText(d['hunt'])
   if 'huntStep' in d:
    step=d['huntStep']-1
    self.targets.setCurrentRow(step)
    if not DEMO and hasattr(self,'raidKey'):self.settings.setValue(self.raidKey,guide['route'][step]['id'])
   if 'huntDone' in d:self.activity.setCurrentIndex(1)
   if d.get('huntTraining'):self.tabs.setCurrentIndex(2)
   if 'news' in d:self.news.appendPlainText(d['news'])
   if 'message' in d and d['message'].startswith(('Raid team ready','Raid prep paused')):self.huntNote.setText(d['message'])
   if 'message' in d and d['message'].startswith('Paused:') and self.info.get('training',{}).get('focused'):self.huntNote.setText(d['message'])
   if 'message' in d:
    self.note(d['message'])
   if 'wallet' in d:
    for entry in d['wallet']:
     if entry['title'] not in self.wallet:continue
     pic,amount,symbol=self.wallet[entry['title']]
     if entry.get('png'):pic.setPixmap(portraitPixmap(entry,21))
     amount.setText(entry['amount'])
   if 'team' in d:self.renderTeam(d['team'])

   if 'chapter' in d:self.chapter.setText(' '.join((d.get('chapter') or 'Game connected').split()))
   self.updateUI()
   if refresh:self.checkTasks()
 def updateUI(self):
  i=self.info;a=i.get('auto',{});ok=i.get('verified',False);listen=i.get('listening',False)
  st=i.get('story',{});storyBusy=st.get('running') or st.get('busy')
  if st.get('last'):self.storyNote.setText(st['last'])
  tr=i.get('training',{});trainBusy=tr.get('running') or tr.get('busy')
  if tr.get('last'):self.trainNote.setText(tr['last'])
  for art,widget,mon in zip(self.portraits,self.trainees,tr.get('team',[])):
   art.setPixmap(artwork(species.get(mon['name'].strip(),'poke-ball'),50))
   widget.setText(('♥ ' if mon.get('uid') and mon.get('uid')==tr.get('buddyId') else '')+('★ ' if mon.get('shiny') else '')+mon['name']+'   ·   Lv.'+str(mon['level']))
  d=i.get("daily",{});dailyBusy=d.get("running") or d.get("busy")
  busy=bool(dailyBusy or trainBusy or storyBusy or i.get('task') or a.get('running') or a.get('busy'))
  self.trainer.setEnabled(not listen and not busy)
  self.link.setText('●  Connected' if ok else 'Verifying' if i.get('link') else 'Waiting for Chrome' if listen else 'Offline')
  self.connectBtn.setIcon(icon('dusk-ball' if listen else 'poke-ball',24))
  self.connectBtn.setText('Disconnect' if listen else 'Connect');self.connectBtn.setEnabled(not busy and not self.closing)
  self.hint.setText('Start reads Adventure and runs enabled background tasks. Change the interval at any time.' if ok else 'On the game tab, click PokeLocal Bridge in the Chrome extensions menu.' if listen else 'Click Connect and turn on PokeLocal Bridge on the game tab.')
  if i.get('oldBridge'):self.hint.setText(f'Reload PokeLocal Bridge {VERSION} at chrome://extensions, then click the extension on the game tab.')
  if not ok:self.chapter.setText('Waiting for live game data')
  self.mode.setText(i.get('task','').capitalize() or ('Running' if a.get('running') else 'Finishing' if a.get('busy') else 'Paused' if a.get('last','').startswith('Paused') else 'Idle'))
  self.refreshDaily.setEnabled(ok and not busy and not DEMO)
  self.renderGlobal(d,ok)
  for key in self.taskRows:
   box=self.flags[key]
   bar,state,desc=self.taskRows[key]
   task=d.get('tasks',{}).get(key,{}) if ok else {}
   locked=bool(task.get('locked'))
   enabled=self.preferences[key] and not locked
   box.blockSignals(True);box.setChecked(enabled);box.blockSignals(False)
   box.setEnabled(not locked and not DEMO and (not dailyBusy or key in ('pension','underground')))
   tint='#ff777e' if locked else '#63dfbf' if enabled else '#8292a6'
   box.setStyleSheet('background:transparent;color:'+tint+';font-weight:600')
   enemy,faces,default,fallback,title=self.dailyArt[key]
   done=task.get('done',False) and not locked
   box.setText(title)
   desc.setStyleSheet('font-size:12px;color:'+('#ff777e' if locked else '#b6c6d5'))
   detail=default if locked or not task else dailySummary(key,task,default)
   if key=='tower' and not locked:
    tint='#ff777e' if not done and task.get('end') and 0<task['end']-time.time()*1000<86400000 else '#63dfbf'
    desc.setStyleSheet('color:'+tint);box.setStyleSheet('background:transparent;color:'+tint)
   desc.setText(desc.fontMetrics().elidedText(detail,Qt.ElideRight,desc.width()))
   rival=task.get('enemy') or ({'name':task['target']} if task.get('target') else {})
   enemy.setPixmap(portraitPixmap(rival,34) if rival else fallback)
   enemy.setToolTip(rival.get('name') or default)
   party=task.get('team',[])
   names=' · '.join(m.get('name') or '#'+str(m.get('id')) for m in party)
   desc.setToolTip(detail+('\n'+names if names else ''))
   for idx,face in enumerate(faces):
    face.setVisible(idx<len(party))
    if idx<len(party):
     face.setPixmap(portraitPixmap(party[idx],26))
     face.setToolTip((party[idx].get('name') or '#'+str(party[idx].get('id')))+'\n'+names)
   state.setStyleSheet('color:'+tint)
   state.setText('Locked · 未解锁' if locked else '✓ Completed'+('  2/2' if key=='candy' else '') if done else 'Off' if not enabled else task.get('text','Not checked' if ok else 'Waiting for game'))
   if enabled and not done and key in ('shiny','candy') and not locked and ok:
    state.setText('Running' if d.get('activeKind')==key else 'Ready' if task else 'Not checked')
   message=task.get('locked') or default+' · '+state.text()
   for w in (box,state,bar):w.setToolTip(message)
   bar.setStyleSheet('QProgressBar{background:'+('#572930' if locked else '#273746')+';border:none;border-radius:4px}QProgressBar::chunk{background:'+tint+';border-radius:4px}')
   if key in ('shiny','candy'):
    total=150 if key=='shiny' else 2
    amount=task.get('pity' if key=='shiny' else 'used',0)
    bar.setFixedHeight(18);bar.setTextVisible(True);bar.setAlignment(Qt.AlignCenter)
    bar.setFormat('—' if locked else f'{amount}/{total}')
    bar.setStyleSheet(bar.styleSheet().replace('#63dfbf','#166e62')+'QProgressBar{color:white;font-weight:600}')
   if key in ('shiny','candy'):
    bar.setRange(0,total);bar.setValue(0 if locked else total if done else amount)
   else:bar.setValue(0 if locked else 100 if done else task.get('value',0))
  ready=ok and not DEMO and (not busy or bool(a.get('running')))
  self.daily.setEnabled(ready and any(self.flags[k].isChecked() for k in ('shiny','candy','boss')))
  self.weekNote.setText('Scheduled for the final 24 hours · Keep Start running' if d.get('towerDue') else '对战塔   ·   Runs in the final 24 hours of the week.')
  self.weekly.setEnabled(ready and self.flags['tower'].isChecked())
  for widget in [self.raidPreset,self.returnPreset]:widget.setEnabled(self.comp.currentIndex()==0 and i.get('task')!='hunt')
  self.exitTrain.setVisible(i.get('task')=='hunt');self.exitTrain.setEnabled(not all(p.isChecked() for p in self.pins))
  self.afterRaid.setEnabled(i.get('task')!='hunt')
  self.comp.setEnabled(i.get('task')!='hunt');self.targets.setSelectionMode(QListWidget.NoSelection if i.get('task')=='hunt' else QListWidget.SingleSelection)
  self.raid.setEnabled(ready and self.targets.currentRow()>=0 and guide['route'][self.targets.currentRow()]['id'] not in self.caught)
  self.updateQueuePreview()
  idx=self.targets.currentRow()
  issues=self.raidIssues.get(str(guide['route'][idx]['id']),[]) if idx>=0 and self.comp.currentIndex()==1 else []
  self.raidWarning.setVisible(bool(issues))
  self.raidWarning.setText('Suggested team unavailable · '+' · '.join(issues)+' · Train or choose My team. Refresh PC after changes.' if issues else '')
  self.coreTrain.setEnabled(ready and any(0<m['level']<100 and not m['busy'] for m in self.raidCore))
  if tr.get('focused') and trainBusy:
   self.huntNote.setText(tr.get('last','Training raid team'))
   for m in self.raidCore:
    for member in tr.get('team',[]):
     if member.get('name')==m['name'] and not m['busy'] and m['level']<member.get('level',0)<100:m['level']=member['level']
   self.renderCore()
  self.rescan.setEnabled(ok and not busy and not DEMO)
  self.follow.setEnabled(ready)
  if d.get('last'):self.dailyNote.setText(d['last'])
  if dailyBusy:self.mode.setText('Weekly' if d.get('activeKind')=='tower' else 'Dailies');a=d
  if storyBusy:
   self.mode.setText('Story · '+st.get('region',''));a=st
  if trainBusy:
   self.mode.setText('Training');a=tr
  for pin in self.pins:pin.setEnabled(not busy)
  self.buddy.setEnabled(not busy);self.priority.setEnabled(not busy)
  self.train.setEnabled(ok and not busy and not DEMO)
  self.story.setEnabled(ready);self.region.setEnabled(not busy);self.queue.setEnabled(not busy)
  self.stats.setText(f"{a.get('checks',0)} checks")
  self.start.setEnabled(ok and not busy)
  self.interval.setEnabled(not self.closing)
  self.scan.setEnabled(ok and not busy and not DEMO)
  self.stop.setEnabled(busy or any(b.isChecked() for b in self.berryBoxes.values()))
 def exited(self,*args):
  if self.closing:self.close()
  else:self.info={};self.updateUI();self.connectBtn.setEnabled(False);self.note('Controller closed. Reopen the dashboard.')
 def closeEvent(self,event):
  if self.proc.state()!=QProcess.NotRunning:
   event.ignore()
   if not self.closing:
    self.closing=True;self.setEnabled(False);self.note('Stopping controller…');self.send('quit');QTimer.singleShot(15000,self.proc.kill)
  else:event.accept()
if __name__=='__main__':
 app=QApplication(sys.argv);app.setStyle('Fusion');app.setStyleSheet(css);win=Window();win.show();sys.exit(app.exec())

