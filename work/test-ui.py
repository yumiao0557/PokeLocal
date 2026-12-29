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
    assert '2.5.0' in w.windowTitle()
    w.detected('Test#123')
    assert w.trainer.text()=='Test#123'
    assert w.targets.count()==67
    w.targets.setCurrentRow(3)
    w.markCaught([481,380])
    assert w.targets.currentRow()==4
    w.targets.setCurrentRow(1)
    w.markCaught([481,380])
    assert w.targets.currentRow()==1
    assert w.proc.state()==QProcess.Running or w.proc.waitForStarted(3000)
    if not w.info: w.proc.waitForReadyRead(3000)
    app.processEvents()
    assert w.info and not w.info['listening']
    print('Dashboard and controller startup passed')
finally:
    w.send('quit')
    w.proc.waitForFinished(4000)
