# 执行进度

2026-10-23：开始本轮常驻批量推理与本地/阿里云节点执行集成。已阅读现有规则与阶段实现，建立计划；正在分配独立模块。

- 完成原生AF3常驻API核查；agent已实现同一ModelRunner与device weights跨目标/批次复用，8项真实进程协议测试通过（受控native模块，未运行实际GPU）。
- 控制面workers模式已接入：CPU准备不要求控制节点有GPU预测命令；不再启动逐目标预测线程。2项模式测试通过。
- 新增显式16卡fleet启动规划与验证；4项fleet测试通过，组内设备无重叠。
- 混合云页面入口已接入，节点/批次/文件传输/故障恢复界面已落盘。
- 独立远程worker协议和实际数据传输正在集成；待真实HTTP双进程演示与故障验收。
- 实际双进程验收完成：24目标全部交付、8个多目标批次、48条hash传输记录、两个resident各初始化一次。证据 hybrid-http-verification.json。
- 真实SIGSTOP故障验收完成：一批中已经接受的1个目标保留原local结果，未交付的2个目标在租约过期后由另一实际HTTP节点接管；18/18最终完成，旧尝试不能覆盖。证据 hybrid-recovery-verification.json。
- 最后集成分发约束：campaign选择本地/阿里云/hybrid，管理员输入长度上限与resident bucket上限参与目标筛选。
- 发现并交付修复：恢复时间线按item关联全部历史batch产生重复node归属；B仅修该显示一致性问题，不影响已验证的任务恢复结果。

最终服务已切换8765 workers模式并保留旧数据。重新执行SIGSTOP故障测试18/18完成，事件归属修复后记录已更新。实际浏览器7组通过（无mock），桌面/手机截图已检查，恢复时间线限制高度可滚动。旧回归记录独立保留。

导出接口新增一致metadata快照：每次200行写临时磁盘文件，再单文件下载，避免坐标/PAE/序列入内存。首次HTTP测试因sandbox拒绝bind，改用本机端口授权执行。

新版验收：后端115发现/114通过/1按需skip；客户端23通过；parser8通过；真实主服务48目标完成及rich浏览器8项通过；隔离浏览器target inspector12项通过；mock cluster5项通过。修复空工作区深链被autoSeed跳转覆盖。最终中文界面与手机截图已检查；最后再次验证新路由/清理后的SIGSTOP恢复。

已完成：最终截图等待过渡后显示正确cluster导航，手机无横向溢出；源码包重建并校验ZIP完整性。主服务保持8765运行，未创建云资源。

用户要求部署先搁置；暂停远程联机/部署文档工作，保留已完成生成器与探针草稿。继续核心管线，选择官方AF3链级MSA/模板复用作为高价值优化。

链复用账本6项测试通过；隔离HTTP与pipeline/export组合22项发现、21过/1按需skip。首次默认sandbox拒绝bind，本机端口授权执行后通过。统计使用SQLite紧凑metadata，不逐条读取prepared/model文件；分页省略entries，详情保留。

完成：链缓存16+旧staged17回归，独立审查无阻断项；真实CPU准备→scheduler→ledger 2×3得5新搜索7命中。最终后端157发现156过1skip，十万项另行过，客户端44过，parser8过；mock链UI8过、真实架构5过、reference详情12过。修复架构图SVG选择器误作用于标题图标，重新截图与手机检查通过。服务8765已恢复（session38602），数据保留，真实部署仍搁置。

持续迭代本轮完成：固定靶标/JSONL流式CLI与UI，指纹续传，准备CPU/内存/磁盘预算准入与面板。172后端发现171过1skip；客户端65过（含两个十万输入内存测试）；新UI11+6、实际服务8、旧详情12过。组合CLI/HTTP/CPU/缓存/账本测试5搜索4命中、低磁盘零领取、重放3重复。服务32521保持运行并保留数据。持续目标active，不部署。

缓存生命周期迭代完成：发布/复制/ZIP维护锁与prepared_cache_key事务索引，受保护引用、异步有界清单、具体digest计划、隔离/恢复/显式purge、取消与中断对账、存储页。独立审查先复现再修同plan并发refs清理竞态及snapshot CAS返回值误报。全后端217发现216过1skip（Python3.12.14，34.046s），客户端65、parser8；十万账本另行7.648s导入/0.13082s末页/0.04585s汇总。新storage mock12/真实临时HTTP浏览器7/主服务只读6、管线只读8过。主缓存只做一次显式只读清单，2whole共338697逻辑字节；主数据无apply。实际隔离恢复逐字节一致和purge只在临时目录。修正live测试对option的isDisabled语义误判：实际DOM disabled=true，改检查DOM属性后通过，无产品改动。服务62600保持8765，保留5campaign/2job，两个回放worker在线；无真实GPU或云部署。

大结果迭代核心完成：source/float64/descriptor、按需PAE接口与UI、result_publication、旧结果下载。全后端250发现249过1skip（74.171s），客户端65（12.463s）、parser8，mockPAE13/真实临时HTTP6/详情12过。D单测初次array.clear不可用已改del buffer[:]；科学类型和TOCTOU独立失败回归均先复现后修。补native worker不生成重复PAE制品与AF3小summary排名快路，随后本轮验收归档。

大结果本轮最终：AF3 summary优先/仅top完整PAE，native worker build_pae=False，控制端独立生成；最终253发现252过1skip（59.46s）、客户端65（12.463s）、parser8；PAE14机制/发布12/独立审查5/API4/传输去重1纳入全测。PAE browser13+实际tempHTTP6、目标详情12、主应用只读8+6通过。十万元数据另过7.677s/0.124165s/0.045675s；2048²实际合成source77,134,000B、RSS29,982,720B、f64 33,554,432B、index3.392s/preview0.009s，保原文/逐值一致。新依赖ijson3.6.0装在项目.venv，source只附requirements。服务51646/8765保留5campaign和2job，未迁移旧数据，未部署GPU/cloud。界面fullPage screenshot取景已修并检查。

## 2026-10-23 MSA迭代交付

实现与独立审查完成；发布后硬退出、过期token、暂停/失败重试、引用保护及预算释放验证通过。后端271发现270过1skip（64.944s）；十万账本另行7.422s导入/0.128754s末页/0.064591s汇总；客户端66过（14.163s）。浏览器契约11/真实HTTP6/原应用只读4通过。主服务session98824，5campaign/2job完整保留，原生库仍未部署。总证据artifacts/msa-preparation-verification.json。

## 2026-10-23 MMseqs搜索后端完成

新增实际adapter+CPU/GPU profile注册与阶段参数/cache身份、AF3 nativepaired/templates、独立搜索设备与过程回收、UI三接点及四步架构。首轮full发现旧worker_mode测试替身未接可选profile参数（1 error），修正签名后完整重跑298发现297过1skip（68.767s）；clients67（14.679s）；新UI契约10/真实HTTP9，旧MSA11/chain8；主只读4/pipeline8。主session52791保留5campaign2job和2回环参考worker；无真实部署。证据artifacts/mmseqs-search-verification.json。

## 2026-10-23 前端体验迭代

完成13组前端问题修复，包含科学着色P1（独立pLDDT不再读B因子）、引擎参数草稿、常驻批次引导、筛选/详情响应乱序、成功提交与刷新失败分离、导出当前筛选、重连状态、缓存分页和键盘焦点。新专项38项与已有66项通过，语法检查通过。旧screening夹具未接profile参数、旧inspector在旧prepare入口注入失败，均修正后保持原断言通过。初次只读测试使用waitForSelector(hidden)默认visible，调整为attached后通过。详见docs/frontend-ux-review.md。

## 2026-10-23 腾讯云与个人网站交付

工作台部署到https://benluo.art/foldspace/，独立public-demo Docker volume，仅公开样例只读。补base path、ijson容器依赖、HTTPS origin门禁与worker路径兼容。原Nginx和portfolio镜像有回退副本。portfolio-fe新增中英featured项目、工程展示、两图切换与已核实public GitHub链接，静态构建发布。14项新增/专项后端、现有API/PAE27和worker10通过；公网工作台4组、portfolio5组通过，原RAG/stock仍200。portfolio原工作区修改未重置或批量提交。细节与回退在deploy/PUBLIC_DEMO.md。

## 2026-10-24 置信度评分排序迭代

业界口径核对后实现批次级置信度筛选：AF3 官方 ranking_score 排序、EBI ipTM 分带（≥0.8/0.6–0.8）与平均 pLDDT（0–100）。SQLite 账本新增 score_* 列与 score_checked 写一次标记，唯一完成路径交付时提取分数；旧数据惰性回填走有界 4MiB compact result 读取，CAS 防并发重复；retry_failed 清陈旧分数。items API 增排序（降序、NULL 最后）与阈值筛选，非法 sort/越界阈值 400。前端批次表格新增置信度列（ranking 加粗、ipTM/pTM/pLDDT 详情、EBI 分带徽标）、排序下拉与条件性 ipTM 阈值快捷筛选（iptmScoredTargets>0 才显示），焦点恢复覆盖新控件。

验收：新增后端 8 项（提取/校验/回填/HTTP 400/SQL 注入陈旧清除）通过；全后端 320 发现 OK（1 按需 skip）；根 tests 67/67；campaign_client 通过；分数浏览器契约 6/6 与既有 browser_campaign 9/9 回归通过。参考回放不含 ipTM：浏览器以 pLDDT 排序验证 UI 契约与 API↔DOM 一致，ipTM 徽标不出现的分支由 metrics 驱动断言覆盖。截图归档 artifacts/campaign-scores.png，模型级目检因工具超时跳过（DOM 断言已覆盖）。排序/阈值实现为元数据级，不代表 GPU 预测吞吐。演示服务（8973）验收后已停止；主服务 8765 未动；无部署。

## 2026-10-24 筛选导出携带分数迭代

按 ColabFold（ranking_debug.txt/scores.json）与 Boltz（confidence.json）等业界导出惯例，补齐 export JSONL 的置信度分数：items 与 export 共享 parse_score_query 校验（同一排序/阈值/400 口径）；新增 backfill_scores 分页回填（seq keyset、干净账本早退、短事务），导出快照前驱动 legacy 行一次性补分；export 行内 resultScores，支持导出筛选子集。前端已交付导出链接携带当前 sort/min_iptm，所见即所得；提示文案与 README 更新。

验收：test_campaign_scores 10 项通过（新增分页回填与导出路由含 legacy 补分/排序/阈值/400 共 2 项）；全后端 322 发现 OK（1 按需 skip，73.944s）；根 tests 67/67；campaign_client 通过；分数浏览器契约 8/8（新增 JSONL 导出顺序与 resultScores、WYSIWYG 链接两项）、browser_campaign 回归 9/9。导出依旧不聚合坐标/PAE，保持一致元数据快照；演示服务 8973 验收后停止；主服务未动，无部署。

## 2026-10-24 置信度分带汇总迭代

按 AF DB pLDDT 四带（≥90/70–90/50–70/<50）与 EBI ipTM 三带口径，批次面板新增已交付目标置信度分布：get() 的 scored 聚合单查询扩展条件计数输出 metrics.scoreBands（未评分交付项不属于任何带，NULL 自然排除）；前端分布行复用分带徽标，无数据段隐藏，tooltip 标注口径与 legacy 行在首次列出/导出后才计入的边界。README 批次管线段同步。

验收：test_campaign_scores 11 项通过（新增分带计数）；全后端 323 发现 OK（1 按需 skip，72.09s）；根 tests 67/67；campaign_client 通过；分数浏览器契约 9/9（新增分布行与账本一致 + 无 ipTM 隐藏段）、browser_campaign 回归 9/9。分带为 SQLite 账本聚合，不代表模型吞吐。演示服务 8973 验收后停止；主服务未动，无部署。

## 2026-10-24 目标详情置信度评分迭代

按 AF3 Server 结果页惯例（ranking_score 源自 ipTM/pTM、EBI 阈值分带）补齐目标检查器的置信度评分区：排名分加粗并副注排名口径，ipTM/pTM/平均 pLDDT 附 EBI 三带与 AF DB 四带徽标及术语 tooltip，明示分数为预测置信元数据而非实验精度。后端零改动（详情 API 已含 resultScores），补 store.item 断言；浏览器契约新增打开检查器验证评分区。

验收：test_campaign_scores 11 项通过；全后端 323 发现 OK（1 按需 skip，73.893s）；根 tests 67/67；campaign_client 通过；分数浏览器契约 10/10、browser_campaign 回归 9/9。演示服务 8973 验收后停止；主服务未动，无部署。

## 2026-10-24 置信度分布条迭代

按 dataviz skill 流程为批次面板新增 ipTM/pLDDT 100% 堆叠分布条：先用 validate_palette 实测发现原分带徽标配色不合格（琥珀/橙 ΔE 6.6），换验证通过的有序色板（绿 #2f7d4f/金 #cfaa2d/橙 #d96820/深红 #9c3226），徽标本身维持原配色；段宽按带计数、2px 表面间隙、外端圆角、逐段 tooltip 与 aria-label，图例行带 swatch+标签+计数（identity 不靠色 alone，金色对比度 WARN 由图例文字 relief）。后端零改动，复用迭代三 scoreBands。

验收：分数浏览器契约 11/11（新增分布条段与图例同步检查）、browser_campaign 回归 9/9、根 tests 67/67、campaign_client 通过、全后端 323 发现 OK（1 按需 skip，72.393s）。分布为 SQLite 账本聚合。截图归档；模型级目检工具本地文件不支持，几何与同步由 DOM 断言覆盖。演示服务 8973 验收后停止；主服务未动，无部署。

## 2026-10-24 批次概览列表迭代

按 run 监控 UI 惯例新增批次概览：≥2 批次时表格列出名称/状态/目标/已交付/失败与 ipTM、pLDDT 迷你分布条（与面板同构造器同口径），点击行切换批次；列表数据来自既有 /api/campaigns 轮询，后端零改动。浏览器契约新增第二批次创建与切换检查。

同时根治迭代 #1 遗留的测试竞态：CampaignScoreHTTPTests 的 app.start() 会启动真实管线 worker 与手工 claim 竞争（负载下两次现形 claim→None TypeError）；该测试类仅走 GET 路由，移除 start() 后确定性消除，全后端复跑 323 OK。

验收：分数浏览器契约 12/12、browser_campaign 回归 9/9、根 tests 67/67、campaign_client 通过、全后端 323 发现 OK（1 按需 skip，73.998s 复跑）。另应用户要求将公开演示（ccef98c）与置信度筛选（bc9b49f）分两个英文 commit 提交。演示服务 8973 验收后停止；主服务未动，无部署。

## 2026-10-24 排名模型切换迭代

按 AF3 Server（结果页默认展示最高排名采样、全部采样可查看、ranking_score 排名）与 ColabFold（ranked_0..4、B 因子列即 pLDDT）两源惯例为三维视图补齐采样切换：≥2 采样时 tabline 出现排名选择器（排名/样本名/pLDDT/排名分），默认排名 1；模型表新增排名分列与"三维查看"动作；非主排名按文件 B 因子四带着色、无可用 B 因子回退按链；下载链接与查看状态跟随当前采样；切换任务自动重置。后端零改动（rankedModels 与 artifact URL 均已存在）。

验收：语法 8 文件、排名模型契约 6/6、着色 vm 6/6（+2 B 因子用例）、workspace-ux 离线 5 套件、隔离 8973 分数契约 12/12、批次回归 9/9、冒烟 12 检查（8974 隔离服务）、根 tests OK、campaign_client 通过、全后端 323 OK（1 按需 skip）。两处环境坑已定位非产品缺陷：冒烟需 CHROME_PATH（Playwright headless-shell 二进制未安装）；workspace_ux_live 前置是常驻主服务，本轮主服务未运行故未复跑，历史绿记录对未改动面有效。模拟 API 契约验证 UI 行为，非新预测或 GPU 性能声明。演示服务用后即停；主服务未动，无部署。

## 2026-10-24 结果制品打包下载迭代

按 AF3 Server / EBI（结果页全部建模结果打包单 zip）与 ColabFold（完成自动下载 result.zip）两源惯例，补齐单任务交付：GET /api/jobs/{id}/archive 把已注册制品（结构、PAE 缓存与 JSON、输入记录；排除路由标记）打包为 zip 一致快照流式下发，completed-only（409）/未知 404，逐成员仍走 artifact() 路径校验；前端制品面板新增"下载全部 zip"，无制品任务不渲染。README API 表与交付段同步。

验收：test_api 19 项通过（+2 归档：字节一致与标记排除、409/404）；排名模型契约 7/7（+1 归档下载）；全后端 325 发现 OK（1 按需 skip，74.9s）；根 tests OK；campaign_client 通过；隔离 8973 分数契约 12/12、批次回归 9/9；冒烟 12 检查（8974）；另加一轮真实回放归档实测：参考回放任务完成后下载 zip 为 8 成员（主结构 + PAE JSON/缓存 + input/ 记录），testzip 完整性通过，Content-Type/Disposition 头正确。归档为制品文件快照，非 GPU 吞吐声明。演示服务 8973 验收后停止；主服务 8765 未动；无部署。

## 2026-10-24 任务列表置信度列迭代

按 SWISS-MODEL（结果表逐模型质量分列 GMQE/QMEANDisCo）与 AF3 Server（列表/结果按置信分数排列）两源惯例，任务表新增置信度列：已完成任务显示平均 pLDDT（AF DB 四带）与 ipTM（EBI 阈值）分带徽标，ipTM 分带复用 campaigns.js 的 campaignScoreBand 全局函数保持口径同源；未评分/未完成显示占位符不虚构，tooltip 注明口径与多采样任务对应排名 1 主结果的边界。后端零改动（列表摘要在剔除大数组时本就保留置信度标量，新增存储测试断言固化该契约）。README 工作流与 test:model-ui 计数同步。

验收：排名模型契约 8/8（+1 列表置信度：双徽标/单徽标/占位符三分支）；test_api StorageTests 4 项通过（含标量保留断言）；全后端 325 发现 OK（1 按需 skip，76.4s）；根 tests OK；campaign_client 通过；隔离 8973 分数契约 12/12、批次回归 9/9；冒烟 12 检查（8974）；真实 HTTP 复验 /api/jobs 列表已完成任务携带 meanPlddt（实测 93.4）。链中该真实检查档首跑因脚本 heredoc 抢占管道 stdin 未执行（测试 harness 缺陷），定位后独立复跑通过，如实记录。徽标为预测置信元数据而非实验精度。演示服务 8973/8974/8975 用后即停；主服务 8765 未动；无部署。

## 2026-10-24 按采样置信度曲线迭代

按 AF3 Server（结果页逐采样置信度图）与 AF2/ColabFold（结构文件 B 因子列即逐残基 pLDDT）两源惯例，补齐 #7 留下的"曲线仍对应排名 1"缺口：查看非主排名采样时，置信度面板曲线改由当前采样结构文件的 CA B 因子导出（bFactorResidueCurve，每残基一条，过滤侧链/重复/非法/跨链），标题注明导出口径；无可用 B 因子返回 null 回退主结果不虚构；切换采样先清曲线防残留。逐采样 PAE 因引擎侧 O(models) 标量纪律与远端 worker 契约明确不做。同步修复 #7 测试夹具 PDB 列位错乱缺陷（两次失败后探针定位：B 因子被列式解析读成 0、#7 浏览器夹具一直静默按链回退），改为列位精确 ATOM 记录。

验收：排名模型契约 9/9（+1 曲线跟随采样）；着色 vm 10 检查（+2 纯函数用例）；workspace-ux 5 套件；隔离 8973 分数契约 12/12、批次回归 9/9；冒烟 12 检查（8974）；根 tests OK；campaign_client 通过；全后端 325 发现 OK（1 按需 skip，71.0s）；真实文件检查：参考回放结构 229 条 CA 的 B 因子全部有效。曲线为结构文件置信元数据，非 GPU 吞吐声明。演示服务 8973/8974 用后即停；主服务 8765 未动；无部署。

## 2026-10-24 任务深链与 URL 路由迭代

按 SWISS-MODEL 工作区（accession 参数化稳定 URL）与 AF DB（每条目公开稳定 URL）两源惯例，补齐任务可分享路由：selectJob 将 URL 写为 #job/{id}，hashchange 先处理 job 分支（selectionRequest 守卫防竞态），前进/后退在任务与视图间安全切换；初始化深链优先于本地恢复，未知 id 回退最近任务并 toast，不出现空白；仅 hash 变更到未知 id 由 404 toast 承接保留当前视图。新增真实服务端到端 tests/browser_deeplink.cjs（4 项）与排名模型契约深链启动检查（10 项）。

验收：深链端到端 4/4（隔离 8973 链内复跑通过）；排名模型契约 10/10；着色 vm 10 检查；workspace-ux 5 套件；隔离 8973 分数契约 12/12、批次回归 9/9；冒烟 12 检查（8974）；根 tests OK；campaign_client 通过；全后端 325 发现 OK（1 按需 skip，68.1s）。两次失败均根因定位非盲试：测试自建参考回放目标（新服务无任务）；query 强制整页导航 + finally 关闭浏览器（同文档导航不触发初始化、未关浏览器挂起 node）。纯前端路由行为，无 GPU 声明。演示服务 8973/8974 用后即停；主服务 8765 未动；无部署。

## 2026-10-24 任务列表置信度排序迭代

按 NCBI BLAST（结果表点击列头按分值排序）与 SWISS-MODEL（模型按质量分排序）两源惯例，补齐任务列表置信度列的排序语义：全部实验表头可点击切换"平均 pLDDT 降序 ↔ 最近优先"，已评分任务在前、未评分完成居中、其余居后，稳定排序保留时间序 tie-break，aria-sort 标注无障碍状态；最近任务紧凑表不受影响。纯前端展示层（sortedJobsForTable 拷贝排序），事件委托绑定兼容表格局部刷新。契约 +1（排序顺序与 aria-sort 断言 + 还原）。

验收：排名模型契约 11/11；着色 vm 10 检查；workspace-ux 5 套件；隔离 8973 分数契约 12/12、批次回归 9/9、深链端到端 4/4；冒烟 12 检查（8974）；根 tests OK；campaign_client 通过；全后端 325 发现 OK（1 按需 skip，75.5s）。一次失败根因定位：mock 数组重排后 detail 夹具按索引展开串号，改按 id 查找。排序为展示层行为，非 GPU 或存储声明。演示服务 8973/8974 用后即停；主服务 8765 未动；无部署。

## 2026-10-24 采样排名分对比条迭代

按 ColabFold ranking plot 与 AF3 Server 结果页惯例，为多采样任务补齐逐采样分数对比视图：模型面板顶部横向对比条（排名分优先，回退平均 pLDDT），标注首名领先幅度与中性解读提示；当前查看采样以状态高亮（同色系单色表数量，不按排名变色）；单采样/参考任务不渲染。契约 +1（共 12 项）：对比条渲染、领先差值、当前高亮与切换联动、宽度单调、单模型无对比条。截图人工核对布局。

验收：排名模型契约 12/12；着色 vm 10 检查；workspace-ux 5 套件；隔离 8973 分数契约 12/12、批次回归 9/9、深链端到端 4/4；冒烟 12 检查（8974）；根 tests OK；campaign_client 通过；全后端 325 OK（1 按需 skip，73.3s）。两次后端套件红均为验证命令调用错误（非产品缺陷），按 README:150 规范调用复绿。展示层行为，非 GPU 或存储声明。演示服务 8973/8974 用后即停；主服务 8765 未动；无部署。

## 2026-10-24 链间界面置信度表迭代

按 EBI AF3 Server 结果解读页与 alphafoldserver.com 官方指南惯例，为多链任务补齐逐链置信度：后端流式与小文件两条解析路径均提取 AF3 chain_ptm / chain_iptm（0–1 校验、64 链上限、重复字段拒绝，原始 JSON 不动），任务列表摘要剔除链级数组、详情保留；前端右栏新增"链间界面置信度"面板，逐链 pTM + 平均界面 ipTM（EBI 阈值分带），面板提示链级均值为 AF3 口径、非对称界面建议结合 PAE 判断（Dunbrack 2025 提醒，中性表述）。

验收：语法、排名模型契约 13/13（+1）；着色 vm 10；workspace-ux 5 套件；隔离 8973 分数契约 12/12、批次回归 9/9、深链 4/4；冒烟 12（8974）；根 tests OK；campaign_client 通过；全后端 326 OK（+1 链向量语义测试：越界/非数值/重复字段/超限警告，1 按需 skip，77.2s）。存储摘要契约测试扩展到 chainPtm/chainIptm。mock 截图人工核对。演示服务 8973/8974 用后即停；主服务 8765 未动；无部署。

## 2026-10-24 低置信区域显示切换迭代

按 AF DB FAQ、PDBe-KB 查看器与 PyMOL 三方惯例，为三维查看器补齐低置信区域显示控制：工具栏循环开关 关 → 淡化 pLDDT<70（0.18 不透明度）→ 隐藏 <50（空样式移除表示）；Surface 模式或无逐残基置信度时如实提示且不切换。实现依据探针实证的 3Dmol 对象 spec 语义（函数选择器被忽略、v.hide 不存在）；两次截图字节相同后按规程插桩诊断，确认状态变化正确、差异属 headless WebGL 画布导出读旧缓冲的捕获限制。

验收：排名模型契约 14/14（+1 三态循环逐原子断言）；着色 vm 10；workspace-ux 5 套件；隔离 8973 分数契约 12/12、批次回归 9/9、深链 4/4；冒烟 12（8974）；根 tests OK；campaign_client 通过；全后端 326 OK（1 按需 skip，77.3s）。演示服务 8973/8974 用后即停；主服务 8765 未动；无部署。

## 2026-10-24 链对界面 PAE 均值迭代

按 Zhu et al. 2023 Bioinformatics（⟨PAE⟩_int 界面残基对 PAE 均值，AF-Multimer 评估口径，https://doi.org/10.1093/bioinformatics/btad352）、ipSAE 预印本（Park et al. bioRxiv 2023，按链对从 PAE 矩阵导出界面分数，https://www.biorxiv.org/content/10.1101/2023.09.20.558044v1）与 EBI Training PAE 解读（PAE 为残基对相对位置置信度，链间非对角块低值即界面排布可靠）三源口径，为多链任务补齐链对界面置信度：索引期对已发布 float64 PAE 二进制单次流式逐行读取，按无序链对同时累计两个方向链间块（PAE(x,y)≠PAE(y,x)）的均值，产出 O(chains²) 标量 result.interfacePae（2..64 条不同链、矩阵 ≤4M 单元，超限如实跳过并警告，非有限值跳过）；parsers 内联 JSON 路径同口径镜像（链 ID 与矩阵对齐才产出）；store 列表摘要剔除、详情保留（与 chainPtm 同策略）；前端链间界面置信度面板内逐链对标签展示（A↔B 界面 PAE 3.2 Å），tooltip 注明 ⟨PAE⟩_int 双向块均值口径，PAE 非对称时方向差异以矩阵为准。后端新增 test_interface_pae_means_follow_zhu_2023_convention（全测 327 项），浏览器契约 14→15 项。改动文件：backend/result_artifacts.py、backend/parsers.py、backend/store.py、web/app.js、web/styles.css、backend/tests/test_result_artifacts.py、backend/tests/test_api.py、tests/browser_ranked_models.cjs、README.md。

验证计划：语法检查、排名模型契约 15/15（+1）、着色 vm 10、workspace-ux 5 套件、隔离 8973 分数契约 12/12、批次回归 9/9、深链 4/4、冒烟 12（8974）、根 tests、campaign_client、全后端 327 OK（1 按需 skip）。演示服务用后即停；主服务 8765 未动；无部署。

验证结果：九层链路全绿——语法 OK、排名模型契约 15/15、着色 vm 10、workspace-ux 5 套件、隔离 8973 分数 12/12、批次回归 9/9、深链 4/4、冒烟 12（8974）、根 tests OK、campaign_client、全后端 327 OK（1 按需 skip）。初跑 T8 因 axis_data 守卫落盘晚于进程导入按旧字节码失败（#16 引入的 None 崩溃，be-tests 套件发现、主线程修复并定向复验 4/4），守卫在位后全链重跑取证通过。安全 grep 全 diff 干净（新增插值均 escapeHTML）。演示服务用后即停；主服务 8765 未动；无部署。

## 2026-10-24 PAE 链边界分隔线迭代

按 ChimeraX `alphafold pae` dividerLines 默认行为（多链 PAE 图画链起止线，文档如实注明可能遮挡链末端残基、可关闭）、PAE Viewer webserver 链标签分段与 EBI Training 链间子块解读三源口径，为 PAE 查看器补链边界分隔线：描述符携带 axisMetadata.token_chain_ids（axisKind=token 且与矩阵两轴对齐、非空字符串≤128）时，采样预览与精确窗口在相邻索引链 ID 变化处画 1px DOM 分隔线（百分比定位，不碰画布像素，可断言可访问）；窗口内单一链、链数超 2..128 或无 token 元数据均不画、不猜链序；默认开启可一键切换（aria-pressed），方法注照录 ChimeraX 遮挡提示与采样短链可能未显示。契约 13→16 项：预览边界与测试侧独立重算逐像素对齐、64×64 瓦片跨界恰 50%、单链窗口隐藏、无元数据不渲染。改动文件：web/pae-viewer.js、web/styles.css、tests/browser_pae_lazy.cjs、README.md。

验证计划：语法、PAE 契约 16/16、排名模型契约 15/15、workspace-ux 5 套件、隔离 8973 分数 12/12、批次回归 9/9、深链 4/4、冒烟 12（8974）、根 tests、campaign_client、全后端 327 OK（1 按需 skip）。演示服务用后即停；主服务 8765 未动；无部署。

验证结果：九层链路全绿——语法、PAE 契约 16/16（+3）、排名模型契约 15/15、workspace-ux 5 套件、隔离 8973 分数 12/12、批次回归 9/9、深链 4/4、冒烟 12（8974）、根 tests、campaign_client、全后端 327 OK（1 按需 skip）。探针几何复核分隔线与画布颜色跃变像素精确对齐（±0.5px、1px 线宽、深浅块均可见）。安全 grep 干净。演示服务 8973/8974 用后即停；主服务 8765 未动；无部署。

## 2026-10-24 导入置信度对齐守卫迭代

按 ChimeraX `alphafold pae`（PAE 轴按索引对应关联模型残基、维度不匹配拒绝关联）、AF3 output.md token_res_ids 对应语义与 PAE Viewer 链标签一致性要求三源口径，为导入路径补 PAE 对齐守卫：parse_confidence 产出 N×N 矩阵与结构解析残基数不等时不挂接（弹 pae 与派生 interfacePae），警告如实说明轴无法对齐、原始 JSON 保留下载；pLDDT 长度守卫既有；对齐矩阵走既有内联/外部化路径。测试扩展对齐与错配双场景，全后端 327。守卫上线即揪出 test_proxy_paths 既有夹具缺陷（1 残基 PDB 配 129×129 PAE 静默挂接），夹具改为 129 残基对齐结构后挂载路径与数值断言全保留。改动文件：backend/server.py、backend/tests/test_api.py、backend/tests/test_proxy_paths.py、README.md。

验证计划：py_compile、定向导入测试、后端 327、根 tests、campaign_client、PAE 契约 16/16、排名模型 15/15、workspace-ux 5 套件、隔离 8973 分数 12/12、批次 9/9、深链 4/4、冒烟 12（8974）。演示服务用后即停；主服务 8765 未动；无部署。

验证结果：十层链路全绿——py_compile、导入定向 2/2、PAE 契约 16/16、排名模型 15/15、workspace-ux 5 套件、隔离 8973 分数 12/12、批次 9/9、深链 4/4、冒烟 12（8974）、根 tests、campaign_client、全后端 327 OK（1 按需 skip）。两次红如实记：夹具缺陷由守卫揪出后对齐修复；mmseqs 心跳测试判负载抖动（隔离 12/12 + 整层 327 复跑绿）。安全 grep 干净。演示服务 8973/8974 用后即停；主服务 8765 未动；无部署。

### 迭代 #19（2026-10-25）：每对链 ipSAE 界面置信度

- 研究：核源发现 ipSAE 定义已从 2023 Cβ≤5Å 演进为 Dunbrack 2025 纯 PAE 公式（PMC11844409 Eq. 14-16），AFDB 已采用同口径展示（PAE<10 Å 且 Cα–Cα<15 Å，分带 ≥0.8/0.7/0.6）；独立佐证 DunbrackLab/IPSAE 与 ProteinIQ。纯 PAE 口径恰与既有 PAE 二进制 + token_chain_ids 管线同构，解析器 CA-only 约束无影响；采用论文公式并在 README 明示与 AFDB 距离限制变体的口径差异。ChimeraX binder 三源（官方文档/prospecting 教程/Trac #17749）留作后续候选。
- 实现：parsers.ipsae_row_score 内核 + parse_confidence 小矩阵路径；result_artifacts._interface_ipsae 流式路径（同 interfacePae 守卫与超限诚实跳过）；导入失配 pop；store 剥离；前端 chips 追加 ipSAE + AFDB 四分带着色。
- 验证：10 层链 t1–t10 全绿（全量后端 328 OK/1 skip；browser_ranked_models 16 项）；t7/t8 首跑红系链脚本漏设 STUDIO_URL（连接拒绝、未触达应用代码），隔离服务器补跑 12/12、9/9 绿；SEC-GREP CLEAN。English commit: feat: per-chain-pair ipSAE interface scores。

### 迭代 #20（2026-10-25）：每对链高置信界面接触残基清单

- 研究：AFDB ipSAE 对口径（PAE<10 Å 且 Cα–Cα<15 Å、两方向较低 PAE）+ ChimeraX alphafold interfaces 参与残基输出形态（四源：AFDB FAQ、Dunbrack 2025、ProteinIQ、ChimeraX 文档+教程页）；Cα 口径恰与解析器单 CA 存储匹配，无需扩解析器；token 轴不猜对齐。
- 实现：parsers.interface_contacts 纯内核（网格 O(n)、区间压缩、512 段截断）；result_artifacts._iter_pae_rows + attach_interface_contacts（engine 顶层 join）；server 导入路径同口径；store 剥离；前端 .pae-contact-row 渲染；自捕并修复 pairs 双计 bug。
- 验证：十层链 t1–t10 全绿（全量后端 330 OK/1 skip；browser_ranked_models 17 项；campaign 12/12、9/9）；SEC-GREP CLEAN。English commit: feat: confident interface contact residues per chain pair。

### 迭代 #21（2026-10-25）：3D 视图界面接触残基高亮

- 研究：PyMOL show sticks, byres … within N of 惯例（四源：Medium 教程、Reddit 实践、pymol.org 官方 Selection Operator 表、InterfaceResidues 脚本）；3Dmol addStyle 官方核心 API 叠加式表示；仅主模型（采样是另一结构）。
- 实现：#iface-toggle + interfaceContactSelection（区间钳制、整数 residueNumber 过滤、链分组）+ applyViewerStyle addStyle stick 强调色叠加 + surface 双守卫；测试 fixture 补 residueNumber（fallback 无残基号选不中原子），18 项断言含选中原子 style 断言与采样视图按钮缺席。
- 验证：十层链 t1–t10 全绿（全量后端 330 OK/1 skip/74.0s；browser_ranked_models 18 项首跑即绿；campaign 12/12、9/9）；链内 SEC-GREP 假阴性已手动复扫 CLEAN。English commit: feat: interface contact residue highlight in 3D viewer。

### 迭代 #22（2026-10-25）：PAE 热图悬停残基身份与联动高亮

- 研究：Jalview（hover→tooltip+linked views）、PAE Viewer PMC10320053（青/橙双色打分/对齐约定）、ChimeraX #17112（双色惯例）、EBI AFDB（联动标配）；hover 联动不动 click 既有窗口契约。
- 实现：pae-viewer 残基身份守卫（token 不猜、unknown 轴仅 inline 放行）+ tooltip 身份 + setPAEHover；app.js 序列条双类 + applyViewerStyle 双色球棍（主模型/非 surface 守卫、key 去重、移出即清）。
- 验证：pae_lazy 18/18 ×2 首跑即绿（含 3D 双色原子断言与 token 负例）；十层链 10/10（全量后端 330 OK/1 skip/74.8s）；SEC-GREP 手动复扫 CLEAN。English commit: feat: PAE hover residue identity and linked highlighting。

### 迭代 #23（2026-10-25）：按 PAE 着色的界面接触线

- 研究：ChimeraX alphafold contacts（<8 Å 画线按 PAE 着色、无 PAE 过滤）+ CASP RR 8 Å + LIVIA cLIR + AF3 contact_probs 工具（四源）；距离口径 Cα（单 CA 存储）。
- 实现：内核 lines=True（8 Å 对 + min-PAE + 2048 截断，顺带根治 #20 None-PAE TypeError）；attach/server 落 interfaceLines；store 剥离；前端 toggle + addCylinder 五档蓝→黄 + removeAllShapes 重建。
- 验证：首链 t9 红（vm stub 缺新 API，测试基建问题）→ 修 stub 重跑 10/10 全绿（后端 331 OK/1 skip；ranked 19 项首跑即绿）；SEC-GREP CLEAN。English commit: feat: PAE-colored interface contact lines。

### 迭代 #24（2026-10-25）：PAE 拖框矩形选区与均值读数

- 研究：PAE Viewer NAR 全文（拖框选区：打分 x 段青色、对齐 y 段橙色、重叠洋红；框下均值读数）+ ChimeraX Recipes Mean PAE（「Mean PAE 5.97 in dragged box /A:139-176 aligned to /A:2-19」句式）+ Jalview/EBI AFDB 联动生态（六源）；纯点击保留 #16「读局部窗口」契约。
- 实现：pae-viewer 拖拽机件（mousedown/>4px 阈值/mouseup 二分：成框→finalizeSelection、纯点击→原窗口加载）；finalizeSelection 原始索引区间 + 非空格均值 + （采样格）标注 + 清除选区按钮 + setPAESelection 仅对齐时联动；Escape 全局键 + stop() 清选区；app.js 三色序列条类 + applyViewerStyle 三色球体（仅行橙/仅列青/重叠洋红，r=1.2）。自审纠错：#22 悬停双色映射与 PAE Viewer 原文相反（打分列应青、对齐行应橙），本轮一并修正（app.js + pae_lazy 断言 + README 三处）。
- 验证：pae_lazy 19/19 首跑即绿（含 mouse.down→move→up 拖拽模拟、均值 4.50 Å 精确断言、Escape 清除、3D 三色原子）；十层链 t1–t10 全绿（全量后端 331 OK/1 skip/72.4s，#24 未动后端）；SEC-GREP 手动 diff-scoped CLEAN。English commit: feat: PAE drag-box selection with mean readout and linked ranges。

### 迭代 #25（2026-10-25）：每对链 AFM-LIS 本地界面度量（iLIS 家族）

- 研究：LIVIA About 度量定义表 + flyark/AFM-LIS 源码（transform/mean 双向实现）+ Kim & Perrimon 2026 bioRxiv + af-analysis 独立实现 + Kim 2024 原始 LIS 论文 + LIVIA Prediction Analysis 阈值页（六源）；actifpTM 候选被排除——正牌需 AF2 distogram（AF3 不产出，Dall'Armellina 2025 明示），LIVIA 亦仅 PAE 近似且自标偏高，诚实优先不实现。
- 实现：interface_contacts 单遍历新增 LIS 家族（conf=1−PAE/12 ROC 优化 cutoff、两方向各自均值再平均、cLIS 限 Cα≤8Å 接触格、iLIS=√(LIS×cLIS) 无接触即 0、LIA/cLIA/iLIA/iLISA）；attach/server 落 interfaceScores；store 剥离；前端 chips 追加 iLIS 按 LIVIA Y2H FPR 分带（0.551/0.339/0.223）着色 + tooltip 全口径说明（Cα 代 Cβ 如实标注）。
- 验证：自捕真 bug——close_pairs 只存 小→大 有序对，反向接触格漏查致 B→A 方向 cLIS 漏计，冒烟对拍手算发现并修复；后端 40/40（手算 fixture 精确断言 LIS 0.6806/cLIS 0.75/iLIS 0.7144）；browser_ranked_models 20/20 首跑即绿；十层链 10/10（后端 332 OK/1 skip/70.8s）；SEC-GREP 手动 diff-scoped CLEAN。English commit: feat: per-chain-pair iLIS local interface scores。

### 迭代 #26（2026-10-25）：3D 界面着色模式（非界面灰化）

- 研究：LIVIA About/Prediction Analysis（Gray non-LIR 选项 + Mol* LIR cartoon 默认视图 + Gradient 链色预设）+ ChimeraX interfaces 官方文档（伙伴链浅灰剪影 Show Contact Residues）+ flyark/LIVIA GitHub README（LIR 链色/cLIR 深色结构渲染）+ PyMOL InterfaceResidues 工作流（Oppenheimer 博客：非界面残基单独灰化）（四源）；actifpTM 候选研究后排除——正牌需 AF2 distogram（AF3 不产出，Dall'Armellina 2025 明示），LIVIA 亦仅 PAE 近似且自标偏高，诚实优先不实现近似口径。
- 实现：#color-mode 新增「界面着色」选项（仅 ifaceData 门控）；applyViewerStyle interface 分支——非界面残基灰底 #8e9ca6（setStyle 字面色）+ 界面残基 per-链色 addStyle 字面色（#21 可观测惯例）；surface 无逐原子样式走渲染期 colorfunc；采样视图/无接触回退按链着色（select 联动回退选中显示）。
- 验证：调试弧线如实记录——首版 colorfunc 断言超时 → 探针证实 3Dmol 将 colorfunc 解析进 WebGL 顶点色、不落 atom.style（字面色才可观测）→ 改字面色方案 → 二次探针证实产品行为正确且切回链色无字面色残留 → 修测试第二断言预期 → browser_ranked_models 21/21 绿；十层链 10/10（后端 332 OK/1 skip/72.7s，#26 未动后端）；SEC-GREP 手动 diff-scoped CLEAN。English commit: feat: interface focus color mode。

### 2026-10-25 迭代 #27：链间 2D 接触图（feat: inter-chain 2D contact map）

- 源：COcaDA 蛋白接触数据库文档（接触图两轴各一条链、每点一对残基、悬停明细、跨链即标准形态）+ ConPlot（Bioinformatics 2021, PMC8428603，接触图/distogram 标准视图）+ LIVIA universal 页（linear contact map 连接物理接触 cLIR 对；PMC13174586）（三源）。
- 实现：renderChainConfidence 每对链一个小 SVG 接触图——每轴一链（链内序列位置、端点结构残基号刻度、链色 Chain 标签）、每点一对 Cα≤8Å 接触残基（悬停 title=残基身份+PAE）、点色=3D 接触线同款五档 PAE 分带（两视图同读）、五档图例一条；复用 #23 interfaceLines 制品零后端改动；PAE 缺失不画点、索引越界/残基数组缺席整组跳过。
- 验证：首跑红在测试侧——fixture 原两条 line 落链 A 内部，被产品跨链守卫正确跳过（真实后端只产跨链对），修 fixture 补两条跨链 line（3D 侧因 B 链无 CA 原子自动跳过，#23 断言原样通过）；复跑 browser_ranked_models 22/22 绿；十层链 10/10（后端 332 OK/1 skip/72.8s，零后端改动）；SEC-GREP 手动 diff-scoped CLEAN。English commit: feat: inter-chain 2D contact map。

### 2026-10-25 迭代 #28：环形接触总览（feat: circular contact map overview）

- 源：LIVIA universal+About（Circular Contact Map chord diagram：弧=链∝长度、cLIR 线跨全部链对）+ AlphaBridge ribbon_plot（PDB-REDO，独立同式）+ COcaDA/ConPlot（#27 家族参照）（三源）。
- 实现：renderChainConfidence 新增 contactChord——弧角∝链残基数、链色带、链标签外置；弦=跨链 Cα≤8Å 接触对、过圆心贝塞尔、五档 PAE 色带与 2D 图/3D 线同语言、悬停 title 同款；与 2D 图同门控（mapGroups 空不渲染）。零后端改动。
- 验证：browser_ranked_models 23/23 首跑即绿；十层链 10/10（后端 332 OK/1 skip/74.2s）；SEC-GREP 手动 diff-scoped CLEAN。English commit: feat: circular contact map overview。

### 2026-10-25 迭代 #29：序列条界面接触残基标记（feat: sequence interface residue marking）

- 源：LIVIA sequence viewer（LIR/cLIR 序列级高亮惯例）+ ProSAT+（H-ITS，序列特征↔结构高亮同型）+ RCSB Sequence Annotations Viewer / Jalview（序列特征轨道通行惯例）（三源）。
- 实现：renderSequence 逐残基判属 interfaceContactSelection()（与 #21/#26 同一后端高置信接触集，仅主模型）→ 链色下划线（同 2D 图/chord 调色板）+ title 标注「界面接触残基」；单一诚实层、不造假 LIR 层；residueNumber 非整/链不匹配跳过。
- 验证：产品侧首红——新代码把返回数组当 Map 用（.get 抛 TypeError 断渲染管线），改 Map-of-Sets 包装后修复；browser_ranked_models 24/24 绿；十层链 10/10（后端 332 OK/1 skip/73.8s，零后端改动）；SEC-GREP 手动 diff-scoped CLEAN。English commit: feat: sequence interface residue marking。

### 2026-10-25 迭代 #30：逐链对 pDockQ/pDockQ2 界面置信度（feat: per-chain-pair pdockq and pdockq2 interface scores）

- 源：Bryant et al. 2022 Nat Comms（pDockQ 原文公式与 sigmoid 常数）+ Zhu et al. 2023 Bioinformatics btad424/PMC10348836（pDockQ2 原文、AFM 偏高警示、其参考实现 pdockq2.py 本用 Cα）+ foldmetrics 变体表（Cα-for-Cβ 文档化变体）+ ProteinIQ DockQ 指南（≥0.23/0.5 阈值）+ LIVIA pDockQ 家族表（五源）。
- 实现：backend interface_contacts 在 close_pairs 单遍累积逐链对 n/界面残基并集/逐方向接触格 plddt 与 T=1/(1+(PAE/10)²) 和；score_rows 追加 pdockq（⟨pLDDT⟩_int×log₁₀n 过 sigmoid）与 pdockq2（逐方向乘积过 sigmoid 取 max，foldmetrics 惯例）；不可算键缺席（无 plddt / 接触格 PAE 缺失）；纯物理接触无 PAE 支持的链对不因 pDockQ 进表（Zhu 指出的假阳性类，不放大）。前端 chips 分带 + tooltip 公式/Cα 变体/AFM 警示；chips 块整体重写为 parts-array 结构。
- 验证：六残基 fixture 手算 pdockq=0.019/pdockq2=0.395 与实现精确一致；三条诚实路径（无 plddt 双键缺席、接触格 PAE 缺失 pdockq2 缺席 pdockq 保留、无 PAE 合格格整行缺席）；legacy 精确断言零改动（fixture 几何 9Å>8 → 键自然缺席）；browser_ranked_models 25/25；十层链 10/10（后端 333 OK/1 skip/72.2s）；SEC-GREP 手动 diff-scoped CLEAN。产品侧两红记录：嵌套模板编辑致 SyntaxError（重写 parts-array 根治）、断言算术错（pDockQ2 0.61 实为 mid 非我期待的 high，产品分带逻辑正确）。English commit: feat: per-chain-pair pdockq and pdockq2 interface scores。

### 2026-10-25 迭代 #31：界面聚焦相机 + 委托监听器幂等修复（feat: interface focus camera with idempotent event binding）

- 源：3Dmol.js 官方文档（zoomTo(sel) 选择居中+slab、空选择全场景、AtomSelectionSpec.predicate）+ ChimeraX view/Focus 官方文档与邮件列表（focus=平移+缩放+裁剪面包裹选中项）+ Mol* Maneuvering 官方文档（选中即聚焦）（三源）。
- 实现：接触行「聚焦界面」按钮 → interfacePairSelection 单链对 {chain,resi} 组 → predicate 选择 → zoomTo 即时聚焦；同键再点回全貌；selectedAtoms 空不聚焦；仅主模型。附带两个真实修复：① t5 harness 静态服务器无缓存头→Chromium 启发式缓存旧 app.js（会话中改文件即踩），补 Cache-Control:no-store；② bindViewEvents 每次 renderMain 重复注册 document 级委托监听器——单击 N 连击（数据排序按钮同病已久），加 bindViewEvents.bound 幂等守卫。
- 验证（长调试弧，诚实全记）：首红貌似点击无效→11 轮探针逐一排除（直调成功/合成点击成功/事件冒泡正常/监听器存在且调用/无异常/无 DOM 重建）→全量插桩终判：单次 click 处理器执行 3 次（focus-path,toggle-off 交替）＝监听器堆叠；初判 Playwright 重试双击/缓存陈旧均被后续证据修正为表象。修复后 browser_ranked_models 26/26 绿；十层链见下；SEC-GREP 手动 diff-scoped CLEAN。English commit: feat: interface focus camera with idempotent event binding。

### 2026-10-25 公开发布更新 20261025-public（部署上云，用户授权）

- 用户指示：合适里程碑收尾即停循环、先部署上云。#31 落库（e2f77ef）后取消 cron 53f50f6b，打磨循环终止于 26 次功能提交。
- 发布准备 9748e3b：Dockerfile pip 层加 Aliyun PyPI 镜像（根治国内构建缓存失效即卡死的既存风险）；.dockerignore 补 .omc/artifacts。
- 流程：rsync 6.0M（排除 .git/.venv/.omc/artifacts/data）→ /opt/protein-studio/releases/20261025-public → `docker compose -p foldspace-public -f compose.yaml -f deploy/public-demo.compose.yaml up -d --build` → 容器 22s healthy。
- 验证：https://benluo.art/foldspace/ 200；带同源 Origin 头 /api/health 200；线上 app.js 含 pDockQ 家族与「聚焦界面」（迭代 #29–#31 已上线）；宿主直连 403 为公开演示同源策略按设计工作；portfolio 邻居 200 不受扰。回滚：旧目录 20261023-public 保留（tag 已覆盖，回滚=旧目录重建）。

### 2026-11-08 迭代 #32：接触图 pLDDT 置信度轨道（feat: contact map plddt confidence tracks）

- 源（上轮循环已四源核证、本轮直接落地）：ConPlot（Bioinformatics 2021, PMC8428603——接触图周边 track 行惯例）；SeqVisToolkit（1D track 叠加到 2D 图）；LIVIA（接触视图旁的 pLDDT track）；easyFold（1D 置信度与 2D 图联动）。
- 实现：renderChainConfidence 每张 2D 接触图两轴外侧各一条 pLDDT 轨道——与轴残基一一对齐、AF DB 四带着色（复用 confidenceColor，与 3D 视图同语言）；连续同带残基 run-length 合并成单 rect；plddt 数组与 residues 长度不符或该侧全无有限值时不画该侧（诚实规则，不猜）；图例按需追加 pLDDT 四带；SVG 版式整体右移扩边（viewBox 160×150→164×158），chord 卡顺带改方形消除既有 6% 纵向压扁。零后端改动（复用 #23 interfaceLines + 主结果 plddt）。
- 验证：TDD 红→绿——测试先行加 job-t 双链 fixture（A 六残基 plddt 含相邻同带对、B 三残基），红在 g.plddt-track-top rect 0≠5（fixture 与断言全通、恰缺功能）；实现后 browser_ranked_models 28/28 首跑绿（含 RLE 合并宽 41.3 精确断言、job-r 无 plddt 零轨道 + 图例无 pLDDT 的负例、任务列表排序含 job-t）；node --check 全过。English commit: feat: contact map plddt confidence tracks。

### 2026-11-08 迭代 #33：PAE 热图 LIS/cLIS 逐格置信视图（feat: lis and clis per-cell confidence views）

- 源：AFM-LIS 原文 Kim & Perrimon 2026（conf=1−PAE/12 逐格、仅 PAE<12 Å 格计入、cLIS 限 Cβ≤8 Å 接触格——本工具单 Cα 存储、沿用 #30 起的 Cα 口径如实标注）+ LIVIA（cLIR 接触过滤与 LIS 热图化口径）+ 仓库既有 LIS 家族 chips（#28 起，前端展示变换与后端公式同口径复用）。
- 实现：pae-viewer 热图模式分段切换（PAE Å / LIS conf / cLIS 接触）——纯前端展示变换、零后端改动、零新请求：LIS 逐格 t=v/12 过原色带（绿=可信与 PAE 视图同向），PAE>12 Å 或非有限值灰显排除；cLIS 仅 Cα≤8 Å 接触格（interfaceLines 的 i|j 双向 Set）着色，非接触格灰显；色标按模式切 conf 1.0/0.0 ↔ Å 尺度，灰色图例按模式注明「缺失/排除」，method-note 附口径句；悬停逐格给 conf 值或排除原因（>12 Å 不计入 / 非接触格未计入 cLIS）；拖框选区改报「平均 conf（计入 n/N 格）」/「接触格 n · 平均 conf」；cLIS 按钮在无 interfaceLines 或残基轴未证对齐（token 轴）时隐藏——不猜接触。模式标签缀「· LIS conf 视图 / · cLIS 接触视图」。
- 验证：TDD 红→绿——测试先行（2×2 fixture PAE [[2,16],[6,10]] + interfaceLines[{i:0,j:1}]），红在 [data-pae-mode] 选择器超时（恰缺功能）；实现后 browser_pae_lazy 21/21 绿（含精确像素断言 conf(2)=RGB(63,109,87)、conf(6)=RGB(132,162,131)、16>12 灰 [196,201,198]、cLIS 四角三灰一绿、悬停/选区/图例文案、负例 remount 无 interfaceLines 时 cLIS 隐藏 LIS 仍在）；node --check 全过；全量后端 unittest 333 OK/1 skip（零后端改动回归确认）；SEC-GREP 手动 diff-scoped CLEAN。English commit: feat: lis and clis per-cell confidence views。

### 2026-11-08 迭代 #34：逐链 LIR/cLIR 残基集（feat: per-chain lir and clir residue sets）

- 源：LIVIA 官方文档（flyark.github.io/LIVIA——LIR=Local interaction residues (PAE ≤ 12 Å)、cLIR=contact residues: LIR also in contact (PAE ≤ 12 Å & Cβ ≤ 8 Å)，CSV 输出 LIR_i/j 计数 + LIR_indices_i/j 紧缩区间，展示层另有 Fill gaps ≤10/Min segment ≥3 仅用于卡通连续性）+ AFM-LIS GitHub（同一口径、close contact Cβ≤8 Å）+ DeepWiki AFM-LIS（LIS/PAE_cutoff 公式与实现行号）（三源一致）。
- 实现：backend interface_contacts LIS 单遍内累积——每个 PAE<12 格把行/列残基同时记入两侧 LIR 集（cLIS 同格判 Cα≤8 Å close_pairs 再记两侧 cLIR 集）；score rows 追加 lir/clir 双链计数 + lirRanges/clirRanges 紧缩区间（复用 _index_ranges、0 起结构索引与 resA/resB 同基），区间超 CONTACT_MAX_RANGES 诚实截断并加 lirTruncated 标记。前端 chips 追加「LIR a+b · cLIR c+d」纯文本 + tooltip 全口径注（Cα 代 Cβ 变体声明）与逐链区间（复用上移的 fmtRanges，1 起显示）；无 PAE 支持的链对自然无此键。零几何新计算、零新请求。
- 验证：TDD 红→绿——后端新测 test_interface_scores_carry_lir_clir_sets（手算 fixture：A2/A3 经 78 Å 远的 B5 成为 LIR 却进不了 cLIR——残基级复现「可信但远距」类；无接触变体 clir=[0,0] 区间空）红在 KeyError 'lir'，实现后绿；既有 4 处精确断言（test_result_artifacts ×3、test_api ×1）按扩展契约补键、其余值零改动。browser_ranked_models 29/29 绿（新增 chips 文本 + tooltip 区间断言）；node --check 全过；全量后端 unittest 零回归。SEC-GREP 手动 diff-scoped CLEAN。English commit: feat: per-chain lir and clir residue sets。

### 2026-11-08 迭代 #35：LIpLDDT/cLIpLDDT 逐链界面 pLDDT（feat: per-chain lipLddt and clipLddt interface confidence）

- 源（#34 研究已三源核证、直接复用）：LIVIA 官方文档指标表（LIpLDDT/cLIpLDDT = average pLDDT of LIR/cLIR residues per chain）+ AFM-LIS GitHub CSV 列（LIpLDDT_i/j、cLIpLDDT_i/j）。
- 实现：backend score rows 在 LIR/cLIR 集上追加 lipLddt/clipLddt 双链均值（round 1）；逐集 all-or-nothing——该集任一残基缺有限 pLDDT 即键缺席（pDockQ「不猜均值」先例，且逐集独立：LIR 缺 pLDDT 不连坐 cLIR）。前端 chips 追加「LIpLDDT x+y · cLIpLDDT u+v」+ tooltip 口径句（AF DB 四带解读提示）。
- 验证：TDD 红→绿——后端扩展 #34 测试（手算 LIR 均值 75.0/70.0、cLIR 85.0/85.0；远距变体 clipLddt 缺席 lipLddt 存活；部分 pLDDT 逐集独立裁决）。一处产品侧测试预期红：我误把逐集 gating 当并集 gating（A2 ∈ LIR ∉ cLIR，去掉其 pLDDT 后 cLIpLDDT 理应存活）——实现正确、测试预期修正并补注释。test_api dimer 零改动（该导入路径无 pLDDT 附着）。browser_ranked_models 30/30 绿（chips 文本 + tooltip 口径断言，checks 29→30）；node --check 过；全量后端 unittest 零回归。SEC-GREP 手动 diff-scoped CLEAN。English commit: feat: per-chain lipLddt and clipLddt interface confidence。

### 2026-11-09 迭代 #36：3D LIR/cLIR 双色着色（feat: lir clir gradient coloring）

- 源（#34 研究三源已核证、直接复用）：LIVIA 官方文档 3D viewer（"LIR regions shown as cartoons; cLIR residues highlighted"，gradient preset = LIR light / cLIR dark per chain，如 Teal #80CBC4/#00897B）+ LIVIA .cxc 脚本（同一浅/深双色惯例）+ AFM-LIS GitHub（LIR/cLIR 定义）。
- 实现：color-mode 下拉新增「LIR/cLIR 着色」选项（仅主模型且 interfaceScores 带 lirRanges/clirRanges 时提供；采样视图/无区间回退按链着色，与界面着色同回退阶梯）。着色：非 LIR 残基灰 #8e9ca6，LIR 残基 = 链色调浅 40%，cLIR 残基 = 链色调深 30%（shadeHex 混色助手）；cartoon/stick 走逐残基 addStyle（LIR 先铺、cLIR 后铺盖过共享残基——cLIR⊆LIR，后到者胜），surface 走 colorfunc。lirSelection() 把后端 0 起结构索引区间经 residues 数组解析成残基号并按链校验（错位区间不上错链的颜色）。
- 验证：TDD 红→绿——红在 lir option count 0≠1；实现后 browser_ranked_models 31/31 首跑绿，含原子级颜色断言（job-r 链 A：cLIR resi 2–3 #6f998b、LIR-only 4–5 #c5e9dd、非 LIR 1/6 灰 #8e9ca6——#9edac6 ±30%/40% 混色精确值；job-m 与采样视图 option 缺席负例）。零后端改动；npm run check 过。SEC-GREP 手动 diff-scoped CLEAN（唯一命中 "task-actions" 子串误报）。English commit: feat: lir clir gradient coloring。

### 2026-11-09 迭代 #37：LIpDockQ/LIpDockQ2 cLIR 限定界面置信分（feat: lipdockq and lipdockq2 clir-restricted scores）

- 源（权威实现级）：Exa 限流 / web-search-prime 空结果后，经 gh api 直接取 flyark/LIVIA python/lis.py（2936 行）逐行核证：LIpDockQ = pDockQ 公式喂 cLIR 界面——either_contact 格（Cβ≤8Å 接触 且 PAE≤cutoff 任一方向，min(两向)≤cutoff 即合格）、N=合格格数每格一次（非 cLIA 双向和）、⟨pLDDT⟩ 取 cLIpLDDT 两链按各链 cLIR 数加权（_wmean_plddt）、N=0 特判字面 0.0（非 sigmoid(0)）；LIpDockQ2 = calc_pdockq2_chain 于同一 either_contact 格逐方向（decay=1/(1+(PAE/10)²)×pLDDT 各自取格均值再乘、pLDDT 按格重复计权/逐方向 valid-mask 排缺 pLDDT 侧）、裸值=两方向 mean2Nullable。常数复用本库已核证的 pDockQ/pDockQ2 拟合常数。
- 实现：parsers.py pdockq_stats 遍 close_pairs 时同pass积累 lipdockq_n + 逐方向 lipdockq2_{plddt,decay,n}（取向按 key 链序）；emission 于 stats 块内——lipdockqn 恒出（计数不需 pLDDT），N=0 出 0.0/0.0（参考特判），N>0 时 lipdockq 需 clipLddt（逐集 all-or-nothing 沿 #35；LIVIA local fix 允许单侧 NaN 带零权——本库不采、缺即缺席并注明）、lipdockq2 逐方向 valid-mask 后均值（本库诚实偏差：两方向全无 valid 格则键缺席，不仿参考输出 0.0——CIF 无 B-factor 是缺数据非「无界面」结论）。前端 chips 追加 LIpDockQ/LIpDockQ2（复用 pdockqBand/pdockq2Band 分带类）+ tooltip 口径句（任一方向、N 语义、加权、缺席规则）。
- 验证：TDD 红→绿——后端新测试七场景（主例手算 0.019/0.208、单方向合格非对称 0.114、cLIR 缺 pLDDT 逐方向 mask 0.129、接触但 PAE 不支持 0.0/0.0/N=0、无接触键缺席、全缺 pLDDT 双缺席），字面量全部 python 复算；两处既有 exact-equality 断言契约扩展 +lipdockqn:1（无 pLDDT fixture 只出计数键）。test_api 零改动。browser_ranked_models 32/32 绿（chips 文本 + tooltip 口径 + ipsae-mid 1→3，checks 31→32）；node --check 过；全量后端 unittest 零回归。SEC-GREP diff-scoped CLEAN（命中仅为 #34 已知 token-kind 注释上下文行）。English commit: feat: lipdockq and lipdockq2 clir-restricted scores。

### 2026-11-09 迭代 #38：actifpTM 界面 pTM（feat: actifptm interface confidence）

- 源（双源核证）：web-search-prime 确认原始论文 Varga JK et al. 2025 "actifpTM: a refined confidence metric of AlphaFold2" Bioinformatics 41(3):btaf107（actual interface pTM——聚焦参与相互作用残基的 ipTM 修正，被引 84）+ 本地 flyark/LIVIA python/lis.py calc_actifptm 逐行（近似实现：TM 变换 1/(1+PAE²/d0²) 仅计接触格、d0=1.24·(max(L,19)−15)^(1/3)−1.8 全复合物长 TM-score 公式、界面残基行均值取最大、两方向取最大）。另核 LIVIA js/livia-util.js 无 actifpTM 分带 → 前端朴素 span、不发明刻度。
- 实现：parsers.py pdockq_stats 同 pass 逐接触格积累 actif_rows（(side,row)→[ΣTM,n]，PAE 缺失格跳过）；d0 预计算含 L<19 钳制（负数立方根防御，6 残基 fixture 直接覆盖该分支）；emission 逐方向取行均值最大、跨方向取最大（ipTM 同式），两方向全无 PAE 接触格则键缺席（诚实规则：缺数据非「无界面」）。前端 chips 追加朴素 actifpTM span + tooltip 口径句（论文引用、近似实现声明、0–1 尺度、缺席规则）。
- 验证：TDD 红→绿——新测试 3 场景（主例 0.007 手算 d0=0.1684/TM(2)=0.00704、非对称镜像不改方向最大值、无接触键缺席）；两处 exact-equality dict 契约扩展 +actifptm:0.007/0.0031（逐一按 fixture 几何与 PAE 手工复算核证）。browser_ranked_models 33/33 绿（chips 文本 + tooltip 断言，朴素 span 不改 band 计数，checks 32→33）；node --check 过；全量后端 unittest 零回归（335→336）。SEC-GREP diff-scoped CLEAN（命中仅为已知 token-kind 注释上下文）。English commit: feat: actifptm interface confidence。

### 2026-11-09 迭代 #39：界面指标 CSV 导出（feat: interface metrics csv export）

- 源：LIVIA 核心交付物即逐链对 CSV（flyark lis.py CSV_HEADER 行 51-58 已于 #37 研究取回），列族 = iLIS/iLIA/iLISA/ipSAE/actifpTM/LIS/cLIS/LIA/cLIA/LIR/cLIR/LIpLDDT/cLIpLDDT/pDockQ/LIpDockQ/pDockQ2/LIpDockQ2/区间索引；缺失值 '' 不猜测。本工具按自有 schema 适配（无 per-direction pDockQ2/合成列则不列，无 pTM/pLDDT 逐链全局列）。
- 实现：前端-only。downloadInterfaceCsv(job)（downloadBlob 复用）：31 列（name/job_id/链对/⟨PAE⟩_int/ipSAE/actifpTM/LIS 族 7 列/LIR-cLIR 计数 4 列 + 1 起区间 4 列/LIpLDDT-cLIpLDDT 4 列/LIpDockQ 族 3 列/pDockQ 族 2 列），UTF-8 BOM + \r\n + RFC 4180 引号转义（含逗号/引号/换行才转义），缺失留空；按钮挂 chips 面板尾部（iscores 非空才渲染，title 注明 LIVIA 口径与缺席规则），handler 走 #export-job 同一绑定区读 state.job.result（与渲染同源）。
- 验证：browser TDD 红（按钮缺失/正则两处自误：BOM 前缀 ^name 不匹配、单段区间不含逗号不加引号——两处均为测试预期错、实现正确，修正并保留 BOM/引号行为断言）→ 34/34 绿（checks 33→34）：job-m 单链负例（无按钮）、job-r 下载事件 + suggestedFilename + 逐列精确行断言。node --check 过；后端零触碰（无需后端套件）。SEC-GREP diff-scoped CLEAN。English commit: feat: interface metrics csv export。

### 2026-11-09 迭代 #40：序列条 LIR/cLIR 双色顶条（feat: sequence lir clir marks）

- 源：LIVIA sequence viewer 以序列级高亮呈现 LIR/cLIR（flyark LIVIA 前端惯例，#36 已核证 gradient 双色语义：LIR=链色浅色调、cLIR=链色深色调、非 LIR 灰化）；ProSAT+ / RCSB Sequence Annotations Viewer 同为序列特征映射惯例（#21 引用已核）。本迭代把 #36 的 3D 双色镜像进序列条——与既有接触下划线（#21/#26 同源接触集）构成两个正交通道：顶条=LIS 可信界面隶属、下划线=物理接触。
- 实现：前端-only。renderSequence 复用 lirSelection()（同一守卫：仅主模型 + interfaceScores 区间，样本视图/无区间任务自动无条）；逐残基 cLIR 优先（子集，暗条）否则 LIR 亮条——strip=background:linear-gradient(to bottom,shadeHex(markPalette[链序],±) 0 2px,transparent 2px)，色值与 #36 三维完全同源（#9edac6±0.4/−0.3=#c5e9dd/#6f998b）；悬停 title 追加「· LIR 残基 / · cLIR 残基（LIR 且 Cα≤8 Å 接触）」；激活时序列容器尾部渲染 .sequence-lir-legend 图例（双色小条样张 + 「下划线=界面接触残基」说明，内联样式零 CSS 改动）。
- 验证：TDD 红→绿。测试断言映射重推导自 fixture（lirSelection 把 lirRanges [[1,4]]/clirRanges [[1,2]] 经 residues 数组解析为 A 链 LIR=残基 2-5、cLIR=2-3——首版断言 nth(1)=亮条是错的，A2 同属 cLIR，修正为 nth(1) 暗条+cLIR title、nth(3) 亮条+LIR title、nth(0) 无条）；实现首版误引 3D 函数局部 chainPalette 致 ReferenceError 打断渲染（waitForFunction 超时定位），改用 renderSequence 本地 markPalette（同值）后 35/35 绿（checks 34→35，job-m 负例：单链无图例）。node --check 过；后端零触碰（无需后端套件，#39 提交后基线 336 OK 已另证）。SEC-GREP diff-scoped CLEAN。English commit: feat: sequence lir clir marks。

### 2026-11-09 迭代 #41：LIR 显示精修参数（feat: lir display gap fill min segment）

- 源（双源核证）：LIVIA 官方文档 flyark.github.io/LIVIA/about.html「LIR Display Options」（Gap filling 默认 10 残基桥接 LIR 段间短断口、Min segment 默认 3 残基剔除孤立碎片且**段内 cLIR 一并剔除**、影响可视化脚本与 3D viewer）+ universal.html UI 原文与参数语义说明（"Gap filling bridges short breaks for continuous cartoon. Min segment removes isolated LIR fragments shorter than the threshold"）。CSV 区间为 lis.py 原始输出不受显示参数影响（CSV_HEADER 已于 #37 核证）。
- 实现：前端-only。三个顶层 helper：refineLirSegments（纯函数：段排序→gap≤N 桥接→len<N 剔除，非法输入安全）、clampLirParam（0-50 钳制）、displayLirSelection（raw lirSelection 逐链压缩成段→精修→回展成集合；cLIR⊆LIR 不变量：桥接不造接触、剔除连 cLIR 一起删；全链剔除返回 null）。三个显示消费点（3D 着色 colorfunc/addStyle 两处 + #40 序列条）统一切到 displayLirSelection；tooltip 区间与 CSV 保持 raw。工具栏新增 #lir-display-params（补隙/最短段数字输入 + 应用按钮，lirData 门控），Apply→state 更新→renderMain 全量重渲（switchViewerModel 同款惯例）；state.lirFillGaps/lirMinSeg 默认 10/3 跨导航持久。
- 验证：TDD 红→绿。函数级 5 断言（page.evaluate 直接调全局函数：桥接/剔除/相邻合并/输入防御）+ UI 全链（min5 → 序列条+图例消失、lir 模式诚实回退链着色；跨 job-m→job-r 导航参数持久仍剔除；min3 Apply → 序列条恢复、viewer 重建（15s 等待）、lir 模式 #6f998b 恢复）。排查过程两次自误教训：①首版「restore 即刻断言 3D 色」漏了 renderMain 后 viewer 自举需数秒（swiftshader）且 color 模式已被重置为 chain——测试断言错而非 app 错，用独立探针（/tmp/lir_probe.cjs 隔离复现）+ 面包屑定位；②诊断 dump 读 loading innerHTML 不能区分 hidden 态。36/36 绿×2 连跑稳定（checks 35→36）、node --check 过、后端零触碰。SEC-GREP 唯一命中 sk-actions="task-actions" 类名子串（良性）。English commit: feat: lir display gap fill min segment。

### 2026-11-09 迭代 #42：逐残基链内 LIS 曲线（feat: intra chain lis chart）

- 源（双源核证）：LIVIA dimer.html 2092-2104 行逐行取回的权威实现（对残基 r 的同链 j≠r 累加：paeAvg=(pae[ri][rj]+pae[rj][ri])/2，≤12 时计 1−paeAvg/12；除以 chainLen−1，chainLen=1 计 0）+ LIVIA 论文（PMC13174586）"residue-level intra-chain LIS and pLDDT charts" 特性描述。与链间 LIS 的口径差异（链间只对 <12 格取均值、链内分母恒为链长−1）已在 dimer.html 原文核实。数据可行性：前端 result.pae 内联矩阵可用（pae-viewer.js:19），残基对齐判据 residues.length===rows===cols（pae-viewer.js:28-33 同款守卫）。
- 实现：前端-only。顶层 intraChainLisSeries(result)（守卫：inline 数组 + 残基对齐方阵 + n≥2，否则 null 不猜；逐链收集索引→逐残基同链双向均值累加→mean() 均值）+ renderIntraLisChart（SVG 折线：每链一条 chainPalette 同源色（新顶层 CHAIN_COLORS 常量，避开局部作用域坑）、0–1 conf 网格、逐链均值图例、单残基链画圆点不画线；title 完整口径与缺席规则）。挂载点 renderConfidence：pLDDT 曲线下方追加；sampleCurve（查看采样）时隐藏——PAE 属主模型，对采样结构展示即口径错配；副标题追加「链内 LIS」。大矩阵 artifact（token 轴）不自动拉全量——维持有界预览原则，仅内联矩阵绘制。
- 验证：TDD 红→绿（红：函数未定义 evaluate 抛错；首绿断言 4≠3——单残基链 path+circle 双元素，断言改 path 3+circle 1 更精确；边缘 deepEqual 未 round，evaluate 内加 fmt 归一）。函数级：5×5 三链夹具手算核对（A 对称均值 5→7/12=0.583333、B 均值 10→1/6=0.166667、C 单残基 0、跨链 30 不计）+ 4 边缘（残基数≠行数 null、非方阵 null、pae null、2×2 对称均值 2.5→0.791667）；UI 级：chart 存在、path/circle 计数、链 A 色 #9edac6、图例 μ0.58/μ0.00 文本；负例：artifact-token 结果无图。pae_lazy 21→22 绿×2 连跑、browser_ranked_models 36/36 回归绿（job-r/job-m 无 result.pae→无图不受扰）、node --check 过、后端零触碰。SEC-GREP 唯一命中 prose "artifact-token" 的 token 子串（良性，token 轴术语非凭据）。English commit: feat: intra chain lis chart。

### 2026-11-09 迭代 #43：链对分数矩阵（feat: chain pair score matrix）

- 源（双源核证）：LIVIA about.html 特性清单原文（"Score matrix — lower-left and upper-right triangles are each independently selectable from iLIS, iLIA, iLISA, ipTM, ipSAE, actifpTM, LIS, cLIS, LIR, cLIR, pDockQ, LIpDockQ, pDockQ2 or LIpDockQ2, each with its own colormap (default: iLIS / iLISA)"，色表 iLIS=Oranges 下三角 / iLISA=Greens 上三角）+ 独立实现 af-analysis（readthedocs `analysis.LIS_matrix()` seaborn N×N 亚基热图、0-1 色标）。本工具无 LIA/cLIA/iLISA（界面面积计数）——上三角默认以 ipSAE 代替并在 tooltip 如实标注，未虚构面积分。
- 实现：前端-only。SCORE_MATRIX_METRICS 七分数定义（key/label/get/tip：iLIS、LIS、cLIS、ipSAE（自 ipSae 数组合并）、actifpTM、LIpDockQ、LIpDockQ2）+ scoreMatrixGridHtml（N×N 网格：i>j 下三角 LL 分、i<j 上三角 UR 分、对角线=intraChainLisSeries 逐链均值（复用 #42）；橙 rgba(226,135,67)/绿 rgba(96,168,122)/蓝灰 三 tint 0.12+0.7·v；缺失 '—' 灰字不猜；>8 链截断前 8 并注明）+ renderScoreMatrix（双 select 选择器 + 整体口径 tooltip）。挂在 renderChainConfidence 表格后；早期返回守卫加 iscores.length。state.scoreMatrixLL/UR 默认 ilis/ipsae 跨导航持久；select change 只就地重渲 #score-matrix-body（不走 renderMain，避免 swiftshader 下数秒 viewer 重建）。
- 验证：TDD 红→绿。3 链夹具（A-B ilis 0.60/ipsae 0.72/actifptm 0.65/lis 0.80、A-C 0.14/0.35、B-C 0.32/0.55 + 5×5 pae 对角线 μ0.58/0.17/0.00）：9 格逐格文本断言、图例「下三角 iLIS / 上三角 ipSAE」、tooltip 含 iLIS=√(LIS×cLIS)、LL 切 lis→(1,0)=0.80、UR 切 actifptm→(0,1)=0.65 且缺失对 (0,2)/(1,2)='—'、单链 mount 无矩阵。排查一处测试侧坑：mount() 的 `chains:[]` 写在 `...value` 之后恒覆盖（矩阵不渲染）——独立探针 /tmp/sm_probe.cjs 证实 app 无辜，改 mount 为 `{chains:[],...value}`（默认值前置，既有调用行为不变）。pae_lazy 22→23 绿×2 连跑、ranked 36/36 回归绿、npm run check 过、后端零触碰。SEC-GREP 唯一命中 #42 既有 prose "artifact-token" 子串（diff 上下文行，良性）。English commit: feat: chain pair score matrix。

### 2026-11-09 迭代 #44：分数矩阵 iLIA/iLISA 选项与事实修正（feat: score matrix ilia ilisa options）

- 源（双源核证）：LIVIA dimer.html computePairMetrics 逐行（line 2601「LIA = (A→B count) + (B→A count); cLIA likewise」——LIS/cLIS 同循环的 lisCountAB/BA 直接计数；line 2558-2559 iLIA=√(liaCount×cliaCount)、iLISA=iLIS×iLIA；CSV iLIA/iLISA toFixed(1)）+ about.html 指标表（LIA=confident interaction area (PAE≤12 Å)、iLIA=geometric mean of interface area counts、iLISA=iLIS×iLIA "not an affinity"）。
- **事实修正**：核证时发现后端 #33（commit 31eec39）起就计算 lia/clia/ilia/ilisa 且 #39 CSV 已导出、job-r fixture 已带——#43 我写的「iLISA 本工具未计算、以 ipSAE 代替」是**事实错误**（tooltip+README 已带出）。本迭代补齐矩阵选项并同步修正三处表述（矩阵 tooltip、README、图例）。
- 实现：前端-only。SCORE_MATRIX_METRICS 增 ilia/ilisa（relative:true——面积量纲非 0-1，按当前矩阵该分数非空格最大值归一着色 0.12+0.7·v/vmax，文本 toFixed(1) 与 LIVIA CSV 同式）；默认上三角 ipsae→ilisa（LIVIA 默认 iLIS/iLISA 完整对齐）；scoreMatrixGridHtml 重构为预扫 grid+vmax 再渲染（着色归一与文本格式解耦）；图例与 tooltip 注明面积量纲相对着色。
- 验证：TDD 红→绿。fixture 增 ilia/ilisa（A-B 20.8/12.48、A-C 4/0.56、B-C 9/2.88）：默认上三角 iLISA 逐格断言（12.5/0.6/2.9）、相对着色 alpha 断言（0.82= vmax 格、0.15=0.56/12.48 格）、UR 切 ipsae→0.72/0.35/0.55、LL 切 lis→0.80、LL 切 ilia→20.8、actifptm 缺失对 '—'、单链负例。pae_lazy 23/23 绿×2、ranked 36/36 回归绿（job-r 自带 lia 族默认渲染 iLISA 上三角）、npm run check 过、后端零触碰。SEC-GREP CLEAN（本 diff 无命中）。English commit: feat: score matrix ilia ilisa options。

### 2026-11-09 迭代 #45：分数矩阵指标全量对齐（feat: score matrix full metric parity）

- 源（双源核证，均在手）：LIVIA dimer.html pairs 表头（line 198：iLIS/iLISA/ipSAE/actifpTM/ipTM/LIS/cLIS/pDockQ/LIpDockQ/pDockQ2/LIpDockQ2/iLIA/LIR(A/B)/cLIR(A/B) 14 列）+ about.html Score Matrix 特性（三角可选指标含 pDockQ/pDockQ2/LIR/cLIR）。本工具唯一不可得的 pair 级 ipTM（需引擎逐对输出）如实注明、不虚构。
- 实现：前端-only。SCORE_MATRIX_METRICS 增 4 项：pdockq/pdockq2（0-1 分数，直接着色）、lir/clir（两链合计计数，relative:true 相对着色）；图例相对着色注记扩为「计数/面积量纲（iLIA/iLISA/LIR/cLIR）」。合计 13 项指标 = LIVIA 除 pair 级 ipTM 外全量。
- 验证：TDD 红→绿。fixture 增 pdockq:0.52/pdockq2:0.61/lir[6,4]/clir[3,2] 等：LL 切 pdockq→(1,0)=0.52、无分数对 (2,0)/(2,1)='—'；LL 切 lir→10.0/3.0/6.0 + 图例 /LIR\/cLIR/；UR 切 clir→5.0/2.0/3.0；actifptm 缺失链复验。pae_lazy 23/23 绿×2、ranked 36/36 回归、node --check 过、SEC-GREP 0 命中、后端零触碰。English commit: feat: score matrix full metric parity。

### 2026-11-09 迭代 #46：Boltz .npz / Chai-1 .npy PAE 导入（feat: boltz chai pae numpy import）

- 源（双源核证）：numpy.lib.format 官方规范（numpy.org v2.5 手册，2026-06-28 更新：`\x93NUMPY` magic + 1 字节主/次版本 + 头长（1.x 两字节 / 2.x-3.x 四字节 LE）+ ASCII/UTF-8 `{descr, fortran_order, shape}` 字典按 64 字节对齐补空格、`\n` 结尾，随后原始数组字节；`.npz` = 含多个 `.npy` 的 zip；object dtype 是 pickle——明确拒绝不反序列化）+ LIVIA universal.html 部署页（导入面原文确认：drop zone 接受 .npz/.npy，"Boltz-1/2: Upload output folder containing .cif, confidence_*.json, and pae_*.npz files"、"Chai-1: …pred.model_idx_*.cif and scores files"、Generic .cif/.pdb+PAE JSON）。Boltz npz 内部数组 key 本网络不可核证（GitHub raw/api/MCP 全阻断，两次失败即停）：解析器设计不依赖该事实——npz 多数组成员 stem 含 pae 优先、唯一成员直用、歧义 400 报错列出数组名，boltz issue #455 已证「单 2D 数组」路径必中。
- 实现：后端为主 + 前端二进制读档。backend/parsers.py 新增 _parse_npy_bytes / parse_pae_npy / parse_pae_npz（stdlib struct+ast+zipfile：dtype 白名单 f2/f4/f8/i*/u*、`=` 规范为 `<`、`|` 仅单字节、非方阵/非 2-D/超 2,000-token 限/数据截断均显式报错、fortran_order 列序展开、npz 成员 128 MiB 上限）；server.py import_structure 新增 confidenceBinary 载荷（1-3 项、basename+扩展白名单 .npy/.npz、base64 严格校验、单文件 ≤10 MiB=MAX_STRUCTURE、双矩阵显式报错；矩阵写入 {"pae": matrix} 并入 confidence dict 走既有 parse_confidence→维度对齐守卫→AFDB 接触/ipSAE/LIS 全下游管线，原始二进制存任务目录注册为 artifact 可下载，confidence 为 list 时显式 400）。前端 web/app.js importStructure 分支 .npz/.npy（arrayBuffer→32KB 分块 btoa base64，>1 个 PAE 矩阵文件前端即拦），index.html 导入对话框 accept=.json,.npz,.npy + 文案与自动校验说明。
- 验证：TDD 红→绿。新 backend/tests/test_pae_numpy_import.py 12 用例（继承 APITests 真实 HTTP 往返）：npy 对齐挂接+artifact 下载、npz pae 成员优先/唯一成员回退、歧义 npz 400 列名、非方阵 400、坏 magic/`|O` object dtype 400、大端 >f8+Fortran 序转置还原、2.0 头 `<i4` 整型、错位矩阵警告+原始文件仍可下载、二聚体 npz 全下游（interfaceContacts 断言）、载荷校验 6 负例、解析器直调截断/空 zip 报错。自排 2 bug：make_npy 运算符优先级（`(10+len)%64`）、测试夹具把 npz 内容命名成 .npy（服务器按扩展选解析器如实报错——工具对、夹具错）。全量后端 375 tests OK（unittest xargs 逐模块，zsh 不分词踩坑一次）、npm run check 过、browser_pae_lazy + browser_ranked_models 双绿、SEC-GREP 唯一命中 prose "2,000-token"（token 轴术语，良性）。English commit: feat: boltz chai pae numpy import。

### 2026-11-09 迭代 #47：ChimeraX / PyMOL LIR 可视化脚本导出（feat: chimerax pymol lir scripts）

- 源（双源核证）：(1) LIVIA 部署实现全套逐行取回——dimer.html generateCxc/generatePml 生成块 + livia-scripts.js（pmlResSpec → `chain X and resi 1-4+57`、hexToRgbFloat → /255 toFixed(3)）+ livia-core.js（resSpec → `/A:1-4,57`、fillGaps/filterSmallSegments）+ livia-util.js（setBlobHref、trimPdb/trimCif），四个外置 JS 全部经 webReader 取回（500 即时重试即成的模式累计 4×）；GitHub raw/api/jsdelivr/zread 全阻断、curl exit 35，webReader 为唯一通道。(2) 官方语法文档：UCSF ChimeraX Atom Specification（cgl.ucsf.edu/chimerax/docs/user/commands/atomspec.html：`/` 链 `:` 残基、逗号列表 + start-end 区间、示例 `#1/A:195,221`）+ PyMOL Wiki Selection Algebra（pymolwiki.org：`chain C`、`resi 100-200`、`+` 列表分隔、and 布尔）。两源在「同一排序建段逻辑、仅分隔符（, vs +）与包装（/A:… vs chain A and resi …）不同」上一致。
- 实现：前端-only。web/app.js 新增 7 个顶层函数：vizRangeRuns（排序→连续段，两种 spec 共用）、vizCxcSpec（`/A:1-4,57`）、vizPmlSpec（`chain A and resi 1-4+57`）、vizHexToRgbFloat（LIVIA 同式 /255 三位小数）、vizStructureFilename（job 名 slug + 结构格式扩展名 pdb/cif）、vizScriptBase（复用 displayLirSelection 精修后 LIR/cLIR 集合 + CHAIN_COLORS × shadeHex(+0.4/−0.3)——与 3D LIR 模式同源，导出脚本复现屏幕所见；无精修后 LIR 的链不进脚本）、buildCxcScript（LIVIA grayNonLir 全结构变体命令序：open/set bgColor white/graphics silhouettes true/lighting soft/hide pseudobonds/color #1 #B0B0B0/逐链 LIR 浅色 spec/hide atoms/show cartoons/逐链 cLIR 深色 spec/view）、buildPmlScript（reinitialize/load/逐链 set_color lir_X clir_X 浮点/bg_color white/cartoon_fancy_helices 1/antialias 2/ray_trace_mode 1/hide everything, all/show cartoons, all/set_color nonlir_gray [0.690]×3 + color all/逐链 LIR 后 cLIR 选区着色/orient）。头部注释注明 1 起结构序号与「结构放脚本同目录或改 open/load 行」。UI：lir-display-params span 增 `.cxc ↧`/`.pml ↧` 按钮（downloadBlob，文件名=结构名换扩展；无 LIR 区间整 span 不渲染、函数返 null 不猜）。分级范围：本轮全结构变体——LIVIA 另有裁剪结构+脚本的 partial 变体（trimPdb/trimCif），留作后续迭代。
- 验证：TDD 红→绿（红：buildCxcScript 未定义）。新 tests/browser_viz_scripts.cjs 5 断言组（注册 npm run test:viz-scripts）：cxc 12 条命令逐条（open 文件名/灰基/LIR-cLIR spec 与色值/present 序）、pml 16 条逐条（set_color 浮点字面断言 0.773/0.914/0.867 等手算值）、精修参数流入导出（minSeg=4 → B 链 3 段整链剔除、cLIR 随段）、按钮下载契约（suggestedFilename=结构名.cxc/.pml、下载内容与 buildCxcScript() 逐字节相等）、无 LIR 负例（函数 null + 无按钮）。自排 2 处测试侧坑：① 夹具 B 链 LIR 2 残基 < 默认最短段 3 被正确剔除（实现无辜——扩夹具至 3 残基）；② boot 竞态——initialize() 的 job-pick/auto-seed 分支与 2.5s pollWorkspace 轮询会在 mount 后覆盖 state.job，API 夹具改为 /api/jobs 与 /api/jobs/:id 同返同一份 completed dimer job 使任何刷新收敛到同一 DOM。pae_lazy 23/23、ranked_models 36/36 回归绿、npm run check 过、后端零触碰。SEC-GREP 唯一命中 "sk-actions"（既有 UI prose "task-actions" 的 sk- 子串，良性）。English commit: feat: chimerax pymol lir scripts。

### 2026-11-09 迭代 #48：partial 变体——裁剪结构 + 指向裁剪文件的脚本（feat: lir partial structure scripts）

- 源（双源核证，均已在手）：(1) LIVIA 部署实现——dimer.html partial 分支（keepMap[ci]=fillGaps(filterSmallSegments(v.lirI)) → 裁剪结构文件 + 脚本指向裁剪文件名、spec-show 仅 LIR 段）+ livia-util.js trimPdb/trimCif 逐行（keepMap[chain]=null 整链|Set 残基号|[min,max]；缺席链整链丢弃；ATOM/HETATM/ANISOU/TER 过滤，TER 按链保留；非坐标行恒保留；残基号保持原序号；CIF 走 _atom_site. 头列解析 auth_asym_id→label_asym_id 回退、auth_seq_id→label_seq_id 回退）。(2) 仓内已核证的同语义实现：backend/parsers.py line[21:22] 链列 + auth_asym_id（label 回退）列梯——列语义与 LIVIA 完全一致，PDB 固定列/mmCIF atom_site 语义双源闭环。
- 实现：前端-only。web/app.js：trimPdbText（LIVIA trimPdb 移植）、trimCifText（_atom_site. loop 头列解析 + 同 keepMap 语义；一行多 tag 亦兼容）、buildLirKeepMap（displayLirSelection 精修后 LIR 集合→keepMap；无 LIR 链缺席即整链裁掉——partial 即「仅界面视图」）、vizStructureFilename(suffix) 扩参（-lir 后缀）；buildCxcScript/buildPmlScript 增 {partial} 选项（文件名指向 -lir 裁剪文件、cxc 逐链 `show #1/A:1-4 cartoons` / pml 逐链 `show cartoons, chain A and resi 1-4` 代替 show-all，其余灰基/LIR 浅色/cLIR 深色命令序不变）。UI：lir-display-params span 增「全结构/仅 LIR」select（state.lirExportMode 跨渲染保持）+ partial 态显示「裁剪结构 ↧」按钮（fetch 当前结构→按格式 trim→下载 -lir 文件）。
- 验证：TDD 红→绿（红：trimPdbText 未定义）。viz-scripts 5→9 断言组：trimPdb/trimCif 单元（合成 mini-PDB/mmCIF：keepMap {A:Set{1}} 下 A:2/B:1 丢弃、TER 按链保留、非坐标行保留）、buildLirKeepMap 精修集合（A 1-4 补隙桥接、B 1-3、C 缺席）、partial 脚本（-lir 文件名 + 逐链 spec-show、无裸 show cartoons/show cartoons, all）、UI 契约（partial 态裁剪结构下载=7 ATOM 行——A1-4+B1-3，A5 与 C 链丢弃、END 保留；.cxc 以 -lir 名下载；切回 full 裁剪按钮消失）。自排 2 处测试侧坑：①结构夹具链列/残基列必须严格 PDB 固定列（首个合成模板残基号列错位 1 列，改用「ATOM 行 slice(6) 前缀替换」构造 TER 行）；②夹具 residueNumber 与 lirRanges 0 基索引换算（B 链起始 idx=5）。结构路由改用合成 dimer PDB（A1-5/B1-3/C1，与残基夹具严格对应）替代 1CRN。viz 9/9、pae_lazy 23/23、ranked 36/36 回归绿、npm run check 过、后端零触碰。SEC-GREP 0 命中（排除既有良性 task-actions prose）。English commit: feat: lir partial structure scripts。

### 2026-11-09 迭代 #49：PAE 热图矩阵色带选择器（feat: pae map color scales）

- 源（双源核证）：(1) LIVIA 部署实现 livia-colors.js 全文经 webReader 取回——MAP_SCALES 结构（PAE: bwr/alphafold 绿/blues/viridis/greys/custom；LIS/cLIS: blues/greens/purples/oranges/reds/greys/viridis/custom）、_mapBwr（蓝=低值可信侧、白中点、红高值）、_mapBlues/_mapGreens（matplotlib Blues (247,251,255)→(107,174,214)→(8,48,107) 与 Greens 锚点逐行）、_mapRamp（分段线性）、viridis 五档 #440154…#fde725、localStorage 逐 map 记忆（livia.paeScale 等键、加载时校验未知值回退默认）。(2) LIVIA About 页 Color Scheme Reference 表（PAE bwr 0→30 Å、LIS Blues 0→1、cLIS Greens、"not affected by the color presets"——热图色带独立于脚本配色）+ matplotlib Blues 官方端点色（#f7fbff/#08306b 公开规范，LIVIA 注释同引）。本工具定位：既有绿色带（(28,83,65)→(236,240,197)，暗=可信）保持默认像素不变——旋钮增档不换开关；LIVIA bwr/Blues/Viridis/灰阶为备选，PAE 与 LIS/cLIS 视图各自记忆。
- 实现：前端-only，web/pae-viewer.js。新增 scaleStops（五调色板 r=0 最不可信→r=1 最可信端点序；green=原色带两档、bwr 三档、blues 三档 matplotlib 锚点、viridis 五档、greys 两档）、scaleRamp（LIVIA _mapRamp 同式分段线性）、bwrColor（LIVIA _mapBwr 移植，r>0.5 蓝侧 R=G=2(1−r)·255、r≤0.5 红侧 G=B=2r·255、r=0.5 恰白）、loadScale（localStorage foldspace.paeScale/lisScale/clisScale 键、未知值回退 green、try/catch 防存储禁用）、scales 模块级一次性加载（LIVIA 同式）、scaleColor/scaleLegendCss。paint() 着色循环改可靠性统一参数：PAE 视图 r=1−v/max、LIS/cLIS 视图 r=1−v/12（绿带下与原 t 参数逐像素等价），缺失/排除格维持 (196,201,198) 灰；paint 同步 #pae-scale 选择器值与 .pae-gradient 图例内联渐变（green 清内联回落样式表原渐变）。render() 在模式切换条内增 #pae-scale select（五选项、title 注明 LIVIA map colors 惯例与逐视图记忆）；mount() 接 change：写入 scales[mode]+localStorage 并重绘。
- 验证：TDD 红→绿（红：#pae-scale count 0）。新 tests/browser_pae_scales.cjs 7 检查（注册 npm run test:pae-scales，内联 3×3 合成矩阵 maxPae=24）：①默认绿带逐像素不变（v=0→(28,83,65)、v=max→(236,240,197)、v=12 中点→(132,162,131) 手算线性内插、null 灰）；②bwr 端点+中点白（0,0,255)/(255,255,255)/(255,0,0)）+图例内联渐变蓝首+localStorage 写入；③blues/viridis/greys 锚点像素（(8,48,107)/(107,174,214)/(247,251,255)、(68,1,84)/(253,231,37)、(0,0,0)/(255,255,255)）；④LIS 视图独立记忆（PAE 已切走仍 green、blues 下 conf 格重着色、PAE>12 Å 排除格恒灰）；⑤模式切回选择器随视图恢复记忆色带并重绘；⑥跨重挂载持久（localStorage 键）；⑦未知存储值 reload 后回退 green、图例回落样式表渐变。自排 2 处：bwrColor 红侧边界公式首版把 r=0.5 写成 (255,0,0)（应为白——中点像素断言抓出）；「remount 即重读 localStorage」的测试假设不成立（LIVIA 同为脚本加载时一次读取），改为 reload 验证加载时回退。pae_lazy 23/23（默认像素回归不动）、viz_scripts 9/9、ranked_models 36/36、npm run check 过、后端零触碰。SEC-GREP 待跑（提交前）。English commit: feat: pae map color scales。

### 2026-11-09 迭代 #50：LIR 截断口径客户端复算（feat: lir cutoff recompute）

- 源（双源核证）：(1) LIVIA dimer.html（webReader 实取）Visualization Script 区「Cutoffs: PAE cutoff (Å) / Cβ cutoff (Å)」输入框 + about.html quick start 第 4 步「Optionally adjust PAE cutoff (default: 12 Å) and Cβ cutoff (default: 8 Å), then click Process」与 conf=1−PAE/cutoff 公式——用户可在处理前调口径、全 LIS 族随之重算。(2) 本仓库 backend/parsers.py interface_contacts 实现逐行核对（行 262-482）：有向格 conf=1−v/LIS_PAE_CUTOFF、v≥cutoff 严格排除、逐方向均值再平均（PAE 不对称化）、cLIS 限 CONTACT_LINE_DISTANCE=8.0 Cα 接触格、iLIS=√(LIS×cLIS)、LIA/cLIA 双向格计数、iLIA=√、iLISA=积、LIR/cLIR 区间 _index_ranges 紧缩、舍入 lis/ilis 4 位/ilia 1 位/ilisa 2 位——客户端复算以本实现为平价锚点（库内已验证公式优先于外部猜测）。
- 实现：前端-only，web/app.js。新增 clampCutoffParam（浮点钳制）、parseStructureCas（结构文本→'chain|resnum'→Cα 坐标映射；PDB 固定列 13-16/22/23-26/31-54，mmCIF _atom_site 复用 trimCifText 的 auth/label 列梯子 + Cartn_x/y/z；同键不同坐标记 ambiguity、调用方拒绝不猜）、computeLirCutoffs（上述后端公式 JS 移植：Map 按无序链对聚合、forward=行链==key[0] 方向、Set 收 LIR/cLIR 双侧、vizRangeRuns 排序后紧缩区间、同舍入位）、applyLirCutoffs（守卫链：仅主模型→内联 PAE 且与残基等长→fetch 结构（appUrl(info.url)，与 #48 裁剪导出同源）→parseStructureCas→逐残基 Cα 对齐校验，任一失败 throw 具体中文错误、UI toast）。lirSelection() 增 override 分支（state.lirCutoffActive && jobId 归属当前任务时以复算 rows 替代 interfaceScores 区间；精修 fill/min 仍叠加）。viewer 工具条 lir-display-params span 增「截断 PAE < [12] Å / 接触 Cα ≤ [8] Å / 按口径重算↔恢复默认口径」控件（cutoffsReady 门控：lirData 且内联 PAE 与残基等长；LIVIA 将 Cutoffs 与 Fill gaps/Min segment 同区放置，本工具同位）。界面 chips span 附加「重算（PAE<X Å/Cα≤Y Å）：LIS/cLIS/iLIS/LIA/cLIA/LIR 计数（其余为 12/8 存储口径）」读数，与存储值并排对照不替换。处理器：apply→applyLirCutoffs→state{Active,Rows,JobId,Pae,Contact}→renderMain（3D/序列条/脚本全联动）；reset→清空。空 rows（口径下无置信格）合法：诚实空集、toast 说明。
- 验证：TDD 红→绿（红：#lir-pae-cutoff count 0≠1）。新 tests/browser_lir_cutoffs.cjs 10 检查（注册 npm run test:lir-cutoffs；7×7 合成有向 PAE 矩阵 + 7 个手放 Cα 坐标——A1/A2/A3/A4 沿 x 3.8 Å 间距、B1 近 A1/A2、B3 近 A2/A3/A4、B2 远、A1-B3/A3-B1 恰 9.10 Å 在 8/10 口径边界）：①控件默认 12/8；②平价锚点——applyLirCutoffs(12,8) 与手算后端行逐字段 deepEqual（LIS 0.4167/cLIS 0.4618/iLIS 0.4387/LIA 10/cLIA 7/iLIA 8.4/iLISA 3.67/LIR 4+3/cLIR 4+2/区间紧缩，方向均值非对称 0.375 vs 0.4583̄ 与 12≥12 严格排除均被覆盖）；③接触 10 Å（cLIS 0.4125/cLIA 9/iLIS 0.4146/iLIA 9.5/iLISA 3.93，LIS 侧不动）；④PAE 13 Å（v=12 边界格纳入、conf 换 1−v/13：LIS 0.4192/cLIS 0.4423/iLIS 0.4306/LIA 11/cLIA 8/iLIA 9.4/iLISA 4.04）；⑤UI 全管线 5 Å（v=5 严格排除；精修 fill10/min3 剔 A 链 2 残基段、保 B 1-3——buildCxcScript 仅 /B:1-3 浅 + /B:1,3 深、无 /A: 规格）；⑥chips 重算读数（含 12/8 存储值并存）；⑦恢复默认（cxc 回 /A:1-4、读数消失）；⑧结构抓取失败（route.abort→toast「结构文件读取失败」、无 override）；⑨残基无对应 Cα（B4 缺失→toast「一一对齐」拒绝）；⑩token 轴 artifact 结果（paeUrl 无内联矩阵）控件隐藏。自排 1 处：toast 5.5s 生命周期致上一错误 toast 占首——改 waitForFunction 按文案等。回归：viz 9/9、pae_lazy 23/23、ranked 36/36、pae_scales 7/7、npm run check 过、后端零触碰（backend suite 不适用）。SEC-GREP：唯一命中 "token-axis"（PAE token 轴术语，既知良性）。English commit: feat: lir cutoff recompute。
- 51｜压缩交付导入（.zip / .gz）· feat: compressed upload —— 真实摩擦：AF3 Server / ColabFold / AFDB 交付常为 zip/gz，此前须先手工解压再逐文件选择。浏览器原生 Compression Streams（DecompressionStream，Baseline 2023-05）使零依赖实现可行。
- 源（双源核证）：(1) MDN DecompressionStream 官方页（webReader 实取）：`blob.stream().pipeThrough(new DecompressionStream(format))` 用法、Baseline widely available since May 2023、gzip=RFC1952 / deflate=RFC1950 / deflate-raw=RFC1951 三格式串。(2) Wikipedia ZIP (file format)（APPNOTE 6.3.x 逐字段转写，webReader 实取）：EOCD 22 字节布局（尾部 22+65535 扫描窗）、中央目录 46 字节条目（真 crc/csize/usize/本地偏移）、本地头 30 字节（name/extra 长度可与中央不同）、通用标志位 0=加密、位 3=数据描述符（本地尺寸置 0、真值随数据后 12-16 字节追加）、位 11=UTF-8 名、method 0=STORE / 8=DEFLATE、ZIP64 哨兵 0xFFFF/0xFFFFFFFF；规范明示「扫本地头无效，须走 EOCD→中央目录」——实现据此以中央目录为尺寸权威（dd 归档正确解）、本地头只供数据偏移。
- 实现：前端-only。web/app.js 新增 decompressBytes（DecompressionStream 特性检测，缺则诚实报错）、gunzipBytes（1f 8b 魔数校验）、zipCentralEntries（EOCD 扫描→中央目录逐条目解析；多分卷/ZIP64 哨兵/目录越位拒绝；目录项 '/' 跳过）、readZipEntry（本地头取 name/extra 长度定数据起点、中央 csize 定长度；method 0 直取 / 8 走 deflate-raw / 其余报 method 号拒绝）。prepareImport 改异步：.zip → 候选=唯一结构（多/零结构、含 .gz 嵌套均诚实报错）+全部 .json/.npz/.npy 条目（加密位先拒、逐条目解压 ≤10 MiB、总量 ≤40 MiB 防炸弹），结构 File 重建为内层名、置信度条目存 state.importConfidenceFiles，对话栏新增 #import-members 成员清单；.gz → 透明解压、内层名驱动格式、内层 .zip 拒嵌套、非结构后缀拒绝。importStructure 置信度循环改「输入框 files + zip 提取条目」合集，.gz 条目就地解压（JSON 与 npz/npy 分支共用），错误报内层名；成功后清 importConfidenceFiles。web/index.html：两 accept 增 .zip/.gz（confidence 增 .gz）、info-note 增压缩交付说明。后端零触碰（payload 契约不变，.npz 服务端 zipfile 解析原样复用）。
- 验证：TDD 红→绿（红：对话框直显 'af3.zip' 而非内层 'model.cif'）。新 tests/browser_compressed_import.cjs 10 检查（注册 npm run test:compressed-import；zip 字节由 Node 逐件手搓——30 字节本地头/46 字节中央条目/22 字节 EOCD/数据描述符 PK\x07\x08+crc32，不经任何压缩库的 zip 写入路径）：①STORE zip（model.cif+scores.json）一次上传：内层 cif 进结构槽、scores.json 自动配对、成员清单「压缩包内 2 个文件」、payload name/format/structureText/confidence 全断言；②deflate+位 3 数据描述符（本地尺寸置 0）以中央尺寸正确解；③单文件 model.pdb.gz 透明解压、内层名定 pdb 格式；④pae.json.gz 经置信度输入框解压合并；⑤zip 内 deflate pae.npz 走 confidenceBinary 且 base64 解码与原字节 deepEqual；⑥双结构拒绝并列名；⑦无结构拒绝；⑧加密位拒绝；⑨method 12 拒绝并报号；⑩11 MiB 解压炸弹在发送请求前拒。自排 3 处：package.json 误将 lir_cutoffs 写成连字符（立即修正）、测试等待竞态（waitForResponse 早于 dialog.close() 返回、下一检查读到旧文件名——改为按期望内层名或错误 toast 等待）、zip 构造器偏移记账 bug（dd 条目偏移 +16 位移——localOffset 应在累加前取）。回归：compressed-import 10/10、lir-cutoffs 10/10、viz 9/9、model 36/36、pae_scales 7/7、storage 12/12、npm run check 过；test:ui 12/12 对真实后端（.venv 启动 + 系统 Chrome，覆盖真实 /api/import 落盘路径）。SEC-GREP 零命中。English commit: feat: compressed upload。
- 52｜参考复合物比对（Fnat/iRMSD/LRMSD/DockQ + CAPRI 分级）· feat: dockq reference comparison —— 闭环缺口：pDockQ 族是「拟合 DockQ」的置信度代理，却无从对一个真实参考复合物算出 DockQ 本尊；LIVIA 预设 hex 值各网络通道（GitHub raw/jsdelivr/webReader）全数不可达后按既定预案转向本项。
- 源（双源核证，web_search_prime 唯一存活通道）：(1) Basu & Wallner 2016（PLOS ONE，PMC4999177，被引 622）：DockQ=Fnat+LRMS+iRMS 合成单值 [0,1]，CAPRI 截断 C1=0.23/C2=0.49/C3=0.80；LRMS=受体叠合后配体骨架 RMSD（取短链为配体）；Collins 2024 JMB 与 Pozzati 2022 独立复述 0.23/0.49/0.80 阈值（共 3 源）。(2) Mirabello & Wallner 2024 DockQ v2（PMC11467047，被引 159）：界面残基=任两重原子 ≤10 Å 跨链残基对（10 Å 惯例，Sumner 2026 复述）；公式常數 1.5/3.5 与 Fnat 5 Å 惯例出自原文（CAPRI Méndez 2003 惯例，Bonvin EMBO 讲义复述 Fnat 语义）。本工具全库 Cα 存储 → Cα 近似口径（Fnat Cα≤5 Å、界面 Cα≤10 Å），卡面如实标注。
- 实现：前端-only，web/app.js。新增 jacobiMaxEigen4（对称 4×4 循环 Jacobi 旋转最大特征对）、kabschFit（Horn 四元数最优刚体叠合：中心化互协方差 S→4×4 四元数矩阵→最大特征向量；正确分量序 (w,x,y,z)——首版误按 [x,y,z,w] 解构致恒等集合旋转 180°，测试即时抓出）、kabschRmsdWith（固定变换 RMSD，LRMSD 复用受体变换于配体）、crossChainContacts（平方距离 ≤ 含边界，5.000 Å 整数精确）、computeDockqComparison（守卫链：选参考→两链不同→参考可用→双结构 fetch（appUrl+parseStructureCas 复用）→链存在→链 ID+残基号交集对齐→受体共同 ≥3→参考有 ≤5 Å 接触→界面 ≥3，任一失败 throw 具体中文错误；Fnat=|N∩M|/|N|、iRMSD=参考 ≤10 Å 界面残基叠合 RMSD、LRMSD=受体叠合后配体 RMSD、DockQ 公式与 CAPRI 分级）、renderDockqCard（右栏卡：参考任务选择（其他已完成含结构任务）、受体/配体链选择（默认长链为受体、互斥自动换位）、计算按钮、读数行（Fnat(保留/总数)/iRMSD/LRMSD/DockQ 分带 chip/界面与共同残基计数/Cα 近似标注）、全口径 tooltip；单链或无结构不渲染）。state 增 dockqRefId/dockqRec/dockqLig/dockqResult（jobId 归属门控，同 lirCutoff 模式）。styles.css 增 .dockq-controls/.dockq-readout/.dockq-note。后端零触碰。
- 验证：TDD 红→绿（红：#dockq-run 不存在超时）。新 tests/browser_dockq_compare.cjs 13 检查（注册 npm run test:dockq-compare；受体 A 3 残基非共线（叠合适定）、配体 B 2 残基，参考原生接触恰 4 对 √17 Å、7 Å 诱饵对不入、全残基界面）：①卡渲染+参考选择器 10 项（自排除）+受体默认长链 A；②缺链 B 拒绝；③配体编号错位（10,11 vs 1,2）拒绝；④结构 404 拒绝；⑤链对无 ≤5 Å 接触拒绝；⑥同链/未选参考前置拒绝；⑦恒等：Fnat 4/4=1、iRMSD 0、LRMSD 0、DockQ 1 High；⑧配体 +10 Å：Fnat 0、LRMSD 恰 10（受体重合恢复恒等）、iRMSD∈[3,5]、DockQ 与自身分量公式一致、Incorrect；⑨整体 90° 旋转+平移：全部指标与恒等相同（Kabsch 恢复变换）；⑩配体 +1 Å：Fnat 1、LRMSD 恰 1、DockQ∈[0.75,0.92]；⑪配体 +(2,2)：恰两对 5.000 Å 边界接触存活（25≤25 整数精确）→Fnat 恰 0.5、LRMSD 恰 √8；⑫读数四指标+分级可见；⑬单链无卡。自排 2 处：Horn 特征向量分量序（见上）、runCompare 显式 jobId（旧版以 evaluate Promise 传参必炸）。回归：dockq-compare 13/13、lir-cutoffs 10/10、compressed-import 10/10、model 36/36、viz 9/9、pae_scales 7/7、npm run check 过；test:ui 因 Playwright chrome-headless-shell 二进制缺失（该套件无 executablePath 覆写、环境性缺口、与本次改动无关）无法本机运行，其余六套全绿共 85 检查。SEC-GREP 零命中。English commit: feat: dockq reference comparison。
