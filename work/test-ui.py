import os
os.environ['QT_QPA_PLATFORM']='offscreen'
from dashboard import QApplication, Window, QProcess
app=QApplication([])
w=Window()
w.show()
app.processEvents()
try:
    assert w.trainer.text()==''
    assert w.targets.count()==67
    assert w.proc.state()==QProcess.Running or w.proc.waitForStarted(3000)
    if not w.info: w.proc.waitForReadyRead(3000)
    app.processEvents()
    assert w.info and not w.info['listening']
    print('Dashboard and controller startup passed')
finally:
    w.send('quit')
    w.proc.waitForFinished(4000)
