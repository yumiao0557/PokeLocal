# PokeLocal

An unofficial Windows dashboard for [PokeCatch](https://pokecatch-online.app/). It reads the Chinese game interface through a Chrome extension and acts in the tab you connect. It supports team monitoring, story progression, level training, daily and weekly tasks, and legendary raids.

**[Download the Windows ZIP](https://github.com/yumiao0557/PokeLocal/releases/latest/download/PokeLocal-Windows.zip)**

## First run

1. Install [Python 3.12 or 3.13 for Windows x64](https://www.python.org/downloads/windows/) with the Python launcher, [Node.js 22 or newer with npm](https://nodejs.org/) and Chrome.
2. Extract the ZIP to a writable folder. Keep it there so Chrome can find the extension. Run **Setup.cmd** with internet access to install Python packages in a local virtual environment and Node dependencies in work.
3. Open **chrome://extensions** in Chrome. Enable **Developer mode**, choose **Load unpacked**, and select the **extension** folder containing manifest.json. Pin PokeLocal Bridge.
4. Sign in to your own game account in Chrome, choose Simplified Chinese and open the main battle page. Keep one game tab open.
5. Run **PokeLocal.cmd**. Enter the trainer name and number shown in the game, such as **Example#1234**. Click **Connect**, then click the **PokeLocal Bridge** icon on the game tab. Check that your trainer is verified.
6. Review the toggles before pressing **Start**. The default refresh interval is 10 seconds. Use **Stop** to stop automation. An action already sent to the game can still finish.

**中文快速连接**　解压后运行 Setup.cmd。在 Chrome 扩展程序中开启开发者模式，加载 extension 文件夹。登录游戏，切换为简体中文，打开主战斗页面。运行 PokeLocal.cmd，填写自己的训练家名称和编号，点击 Connect，再点击游戏页上的扩展图标。确认账号和各项开关后点击 Start。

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
