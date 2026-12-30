# PokeLocal

An unofficial Windows dashboard for [PokeCatch](https://pokecatch-online.app/). It reads the Chinese game interface through a Chrome extension and acts in the tab you connect. It supports team monitoring, story progression, level training, daily and weekly tasks, and legendary raids.

**[Download the Windows ZIP](https://github.com/yumiao0557/PokeLocal/releases/latest/download/PokeLocal-Windows.zip)**

## Updating to 2.5.2

Stop the previous dashboard and close it. Extract the new ZIP and run Setup.cmd. In Chrome, remove the previous unpacked PokeLocal Bridge if the folder changed, then load the new extension folder. Refresh the game tab. The dashboard and Chrome extension must both show **2.5.2**. Start the dashboard before turning on the bridge.

The dashboard reads the trainer ID from the game header. If you switch accounts, disconnect and reconnect. Story mode handles routine catch and gym result prompts. You can also dismiss them manually.

Legendary Catch checks your PC for the opening normal-form team. The training helper uses Kanto League and may replace unpinned team members below Lv.100. Review Keep slots first. Suggested raids require available Lv.100 recommendations and permit one Mega. A separate raid preset can be upgraded with a matching Mega. Starting from an existing legendary zone restores the return preset on exit and keeps the current map when the original Adventure chapter is unknown.

## First run

1. Install [Python 3.12 or 3.13 for Windows x64](https://www.python.org/downloads/windows/) with the Python launcher, [Node.js 22 or newer with npm](https://nodejs.org/) and Chrome.
2. Extract the ZIP to a writable folder. Keep it there so Chrome can find the extension. Run **Setup.cmd** with internet access to install Python packages in a local virtual environment and Node dependencies in work.
3. Open **chrome://extensions** in Chrome. Enable **Developer mode**, choose **Load unpacked**, and select the **extension** folder containing manifest.json. Pin PokeLocal Bridge.
4. Sign in to your own game account in Chrome, choose Simplified Chinese and open the main battle page. Keep one game tab open.
5. Run **PokeLocal.cmd**. The dashboard starts listening automatically. Click the **PokeLocal Bridge** icon on the signed-in game tab. Your trainer ID fills in automatically. Check that your trainer is verified.
6. Monitoring starts after trainer verification. Enabled background tasks can act immediately, including claiming and dispatching Underground teams. Use **Start** to resume after stopping. The default refresh interval is 10 seconds. Use **Stop** to stop automation. An action already sent to the game can still finish.

**中文快速连接**　解压后运行 Setup.cmd。在 Chrome 扩展程序中开启开发者模式，加载 extension 文件夹。登录游戏，切换为简体中文，打开主战斗页面。运行 PokeLocal.cmd，点击游戏页上的扩展图标，自动读取训练家名称和编号。验证成功后自动开始监控，并执行已开启的地下通道和培育屋任务。点击 Stop 暂停，点击 Start 恢复。

## Before automating

- Check the game's rules and supervise your first run. Automation can change teams, evolve Pokémon, spend attempts, dispatch expeditions and consume items. Disable nursery, underground and berry toggles for passive monitoring. Enabling an inactive berry can use two items.
- Start daily tasks and weekly tasks separately. For legendary raids, check the raid preset, return preset and action after capture. Save your preferred team in game first.
- The bridge listens locally on 127.0.0.1 port 17558. Run only one copy. No game password, Google credentials or API key are needed by PokeLocal. Only use it on a trusted computer.
- For another account, stop and close the app, switch accounts in Chrome and reconnect with the new trainer ID. Use separate extracted folders to isolate settings. Keep preferences.ini and daily-state.json in work private.
- Optional Qwen features use a local Ollama server on port 11434. Install Ollama and run **ollama pull qwen3:4b** for those features. The download excludes model weights and game artwork. Some icons use placeholders.
- If connection fails, check your trainer ID, close extra instances, reload the extension and refresh the game tab. After updating, load the new extension folder and reconnect. Game interface updates can break selectors.

## Development

From the project root after setup, run the following in PowerShell. Browser tests use simulated pages. The dashboard startup test expects a fresh settings folder.

~~~powershell
.\.venv\Scripts\python.exe work/test-ui.py
Set-Location work
npm ci
npx playwright install chromium
npm test
~~~

## References

Team and route planning draw on the [progression guide](https://eeeeeeeedison.github.io/pokecatch-online-guide/guide/progression-teams) and [legendary route guide](https://eeeeeeeedison.github.io/pokecatch-online-guide/guide/legendary-route). Species and type references include [PokéAPI](https://github.com/PokeAPI/pokeapi). This project is independent of the game and its creators.

Setup.cmd downloads 67 legendary portraits from the [PokeCatch Online Guide](https://eeeeeeeedison.github.io/pokecatch-online-guide/guide/legendary-route) using its [form IDs](https://github.com/eeeeeeeedison/pokecatch-online-guide/blob/main/docs/.vitepress/theme/utils/sprite.ts). Rerun Setup.cmd to retry missing portraits. Restart PokeLocal and reload the extension in Chrome after upgrading.

安装时会从攻略站下载 67 张传说宝可梦图片。缺图时可重新运行 Setup.cmd。更新后请重启程序并在 Chrome 扩展管理页面重新加载扩展。
