# Atlas

一个本地优先的自我成长与兴趣管理空间，包含日记、清单、便签和回顾。

[English](README.md) · [程序接口](docs/API.md) · [手机与 PWA](docs/Phone-and-PWA.md)

记录自己感兴趣的事、实际花过的时间，以及以后还想再看的点子。Atlas 在自己的电脑上运行，以 JSON 文件保存记录，无须账号或云端数据库。

<!-- All screenshots use fictional demo records. -->

## 日记

记录活动和用时，再搜索、按日期或领域筛选，或批量导入记录。日记、清单、便签都至少有一个领域，内容交叉时可选多个。领域筛选匹配任一所选项，标签筛选则要求全部包含。把活动关联到清单条目，一次操作就能保存日记并更新进度或状态。用时和进度分别记录，不凭读了多少页推算花了多少分钟。

![关联阅读进度和便签的日记条目](docs/images/journal-zh.jpg)

## 清单

把书、专辑、课程、项目和其他兴趣放在一起，添加类别、标签、收藏，以及网页或文件链接。需要时记录进度，也可以留空。同一批条目支持三种浏览方式。

### 列表

用紧凑的行对比名称、类别、状态、进度和添加日期，点击列标题即可排序。

![清单列表视图](docs/images/collection-list-zh.jpg)

### 看板

按状态分组，查看哪些事项待处理、进行中或已完成。

![清单看板视图](docs/images/collection-board-zh.jpg)

### 网格

用卡片浏览，给每个条目的详情多留一点空间。可统一调整卡片宽度，让布局适合自己的屏幕。

![清单网格视图](docs/images/collection-grid-zh.jpg)

## 回顾

查看各领域用时、每日活动和完成情况。一条活动完整归入每个所选领域，因此领域统计会交叉，总用时只计一次。也可以在统计旁保存自己的日、周或月复盘。

月视图把整个月的活动和完成日历放在一起。

![回顾月视图](docs/images/review-month-zh.jpg)

在周视图中，点击图表或日历中的某一天，即可查看当天的统计和记录，同时保留整周的上下文。点击空白处返回本周。

![支持选择单日的回顾周视图](docs/images/review-week-zh.jpg)

## 便签

用 Markdown 保存点子和短笔记，支持标签、搜索、上传和自动保存，可用网格或列表浏览。一条便签可以关联多条日记，一条日记也可以关联多条便签；时间轴展示关联活动，不额外累加统计用时。

![带关联日记时间轴的便签](docs/images/note-zh.jpg)

## 语言和搜索

界面可在中英文之间切换，自己的标题、标签和正文保持原样。搜索支持中文、全拼和首字母。标签建议方便复用已有标签，也允许自由新增。

## 启动

建议 Python 3.10 或更新版本。浏览器界面面向 Windows、macOS 和 Linux，无须 Mac 原生应用。

**Windows（PowerShell）**

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe run.py
```

**macOS / Linux**

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python run.py
```

启动器打印实际地址并打开浏览器，只启动 Atlas。按 Ctrl+C 关闭；没有真实操作十分钟后也会自行退出，页面后台轮询不续期。退出后再次运行启动器即可。

正常启动时记录为空。要用独立临时目录试用任一界面语言的虚构样例，选择一条命令：

```sh
python run.py --demo --language en
python run.py --demo --language zh
```

请使用虚拟环境中的 Python。样例记录在进程退出后清理，不会替换正常记录。

## 数据与手机访问

通过 `--data-dir PATH` 指定记录目录，启动器会显示实际使用的目录。更新 Atlas 时，请把记录目录与源码仓库分开保留。记录、偏好、锁文件和备份都是普通本地文件，不会发送到 GitHub。

每个人运行自己的副本，使用自己的数据。这是单用户本地应用，并非面向公众的多用户托管服务。可选的手机访问仅使用局域网，支持添加到 iPhone 主屏幕；完整的 service-worker PWA 需要受信任的 HTTPS，编辑时电脑上的服务也需要保持运行。见[手机与 PWA 设置](docs/Phone-and-PWA.md)。

## 接口与可选集成

CLI 和 HTTP 接口与界面使用相同的校验、版本检查、锁和备份机制，也支持关联活动更新以及日记与便签的引用。命令和数据格式见[程序接口](docs/API.md)。

不配置外部软件也能完整使用 Atlas。可选的[适配层约定](docs/Adapters.md)接收通用活动导出或结构化资料，无须依赖特定应用。配置后的只读活动显示在日记中，不会自动填入清单。

## 样例

样例包含 **Edward W. Said** 的 **《东方学》Orientalism**，选用 Penguin Modern Classics 英文平装版，ISBN `9780141187426`，**432 页**（[出版社](https://www.penguin.co.uk/books/57454/orientalism-by-edward-w-said/9780141187426)），以及 Ariana Grande 的 **petal**，官方标题为单数、小写（[官方专辑页](https://shopuk.arianagrande.com/collections/petal/products/petal-digital-album)）。

日期、用时、阅读进度和个人感想均为虚构。阅读样例的一条日记把进度从第 24 页推进到第 48 页，同时独立记录 35 分钟用时。专辑的样例收听时长是一次活动的用时，不代表专辑的实际总时长。仓库不包含书籍正文、音乐、歌词或封面图片。

## 开发

```sh
python -m unittest discover -s tests -p 'test_*.py'
node --test "tests/*.mjs"
python scripts/check_release.py
```

只有前端测试需要 Node.js。开发请使用可丢弃的数据目录。另见[贡献说明](CONTRIBUTING.md)和[版本同步流程](docs/Release-workflow.md)。

## 许可证

[MIT](LICENSE)。第三方声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
