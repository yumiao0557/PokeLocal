from pathlib import Path
import json, subprocess
from concurrent.futures import ThreadPoolExecutor
from PySide6.QtGui import QImage

root = Path(__file__).resolve().parents[1]
ids = json.loads((root/'work/raid-sprites.json').read_text())
(root/'assets').mkdir(exist_ok=True)

def fetch(pair):
    game, sprite = pair
    assert game.isdecimal() and sprite.isdecimal()
    path = root/'assets'/(game+'.png')
    if path.exists() and not QImage(str(path)).isNull():
        return True
    try:
        data = subprocess.check_output(['curl.exe','--retry','1','--max-time','12','--max-filesize','200000','-fsS',
            'https://eeeeeeeedison.github.io/pokecatch-online-guide/sprites/pokemon/'+sprite+'.png'])
        if not QImage.fromData(data,'PNG').isNull():
            path.write_bytes(data)
            return True
    except (OSError, subprocess.CalledProcessError):
        pass
    return False

with ThreadPoolExecutor(5) as pool:
    count = sum(pool.map(fetch,ids.items()))
print(f'Legendary portraits: {count}/{len(ids)}' + (' - rerun Setup.cmd to retry missing images' if count<len(ids) else ''))
