import sys
sys.argv.append('--no-connect')
import os
os.environ['QT_QPA_PLATFORM']='offscreen'
from dashboard import QApplication, Window, QProcess
app=QApplication([])
w=Window()
w.show()
app.processEvents()
try:
    assert w.trainer.text()==''
    assert '2.5.1' in w.windowTitle()
    w.detected('Test#123')
    assert w.trainer.text()=='Test#123'
    assert w.targets.count()==67
    w.resize(1160,900)
    app.processEvents()
    small=w.targets.iconSize().width(),w.partyCards[0][0].width()
    w.resize(1920,1080)
    for i in range(w.tabs.count()):
        w.tabs.setCurrentIndex(i)
        app.processEvents()
        assert w.tabs.currentIndex()==i
    assert w.targets.iconSize().width()>small[0] and w.partyCards[0][0].width()>small[1]
    w.resize(1160,900)
    app.processEvents()
    assert w.targets.iconSize().width()==small[0]
    w.targets.setCurrentRow(3)
    w.markCaught([481,380])
    assert w.targets.currentRow()==4
    w.targets.setCurrentRow(1)
    w.markCaught([481,380])
    assert w.targets.currentRow()==1
    w.pcStamp='PC checked 12:34:56'
    w.afterRaid.setCurrentIndex(2)
    w.targets.setCurrentRow(7)
    w.markCaught([145])
    w.updateQueuePreview()
    assert '雷电云 → 急冻鸟' in w.queuePreview.text(),w.queuePreview.text()
    w.afterRaid.setCurrentIndex(1)
    assert 'Stop after catch' in w.queuePreview.text()
    assert w.proc.state()==QProcess.Running or w.proc.waitForStarted(3000)
    if not w.info: w.proc.waitForReadyRead(3000)
    app.processEvents()
    assert w.info and not w.info['listening']
    print('Dashboard and controller startup passed')
finally:
    w.send('quit')
    w.proc.waitForFinished(4000)
