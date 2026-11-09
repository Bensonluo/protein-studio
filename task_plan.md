# 常驻批量预测与混合云执行 · 2026-10-23

目标：同一 GPU 模型进程跨目标、跨批次复用；本地 16 卡与阿里云 GPU 通过实际节点协议领取批次，校验准备数据传输、逐项结果回收、心跳租约和故障恢复；界面展示真实节点与传输状态。

## 阶段

1. [完成] 核查已有阶段账本及官方 AF3/ColabFold 常驻接口，确定统一协议。
2. [完成] 实现可跨批次复用的 resident runner；原生AF3/受控安装模块与reference进程协议回归通过。
3. [完成] 实现节点注册、兼容性/长度桶批次领取、带校验准备包传输、逐项上传与提交、租约恢复。
4. [完成] 集成调度、API、节点/传输/批次可视化及配置文档。
5. [完成] 验证多批次同进程、部分失败、节点丢失、传输完整性与浏览器实际流转。

## 约定与约束

- 真实模型未安装，不用 fixture 性能冒充 GPU 推理性能；验证实际进程复用、控制面和文件流转。
- 常驻模型实例须真正跨请求复用，不能只驻留一个反复启动模型 CLI 的 wrapper。
- AF3 原生多个目标逐个执行属于批量执行；不冒称模型支持未实现的张量 minibatch 或组内多卡。
- 默认不购买云实例、不创建收费资源；阿里云节点以可部署 worker 接入现有 GPU。
- GPU 拓扑按配置与实际注册分开显示，本地16卡是用户事实，不冒称此Mac有16卡。
- 预备库主要留在CPU搜索侧，节点传输完整的准备产物与校验清单。

## 错误与修复

- SIGSTOP故障脚本首次在信号发送前退出：把批内deliveryState固定当作uploaded，实际API会随验证阶段变化。修正为按members.stage为validating/completed判定已接收，不涉及核心调度失败。

最终验收：后端101通过/1按需skip，客户端23通过，真实HTTP双节点24目标及失联18目标测试通过；live浏览器7组通过。真实GPU/阿里云实例仍需部署验收，fixture不作为性能证据。

## 新一轮：更丰富的可视化与管线操作

目标：把静态的流程卡片升级为真实状态驱动的拓扑与队列态势，提供批次/目标检查与排障，保留常驻和逐项提交的执行机制。

1. [完成] 复核当前服务/UI/API，确定新增态势与交互数据契约。
2. [完成] 后端全局阶段/可领取资格诊断，避免近期窗口冒充总量。
3. [完成] 动态混合执行拓扑、可点击阶段/批次/节点、目标详情与导出。
4. [完成] 实际服务与桌面/手机验收、修复、源码打包。

视觉约定：延续深绿和黄绿，动画反映真实工作状态；空闲显示空闲，规划16卡不冒充在线卡；不捏造利用率、GPU秒或ETA。

最终：新路由/清理代码下再次SIGSTOP恢复18/18，保留已接收1项并重领未提交2项；全测114过/1按需skip、客户端23、parser8；新增live浏览器8与隔离详情12通过。最终截图修正为页面顶部取景，归档排除运行数据与凭据。

## 真实 AF3 与数据库部署（用户明确搁置）

固定版本、配置生成器、启动器、数据库/GPU探针已保存并做局部工具测试。完整部署执行和现场验收搁置；verify_af3_campaign.py为未验收草稿，不宣称部署完成，不继续索取节点入口。

## 用户纠偏：部署搁置，继续打磨管线

- 真实服务器接入、部署执行及完整部署runbook由用户明确搁置，不再继续请求节点入口。已有未部署工具保存为草稿，不宣称实机运行。
- 当前重点：从官方AF3的固定链复用方案改进大规模target×candidate筛选，避免每个组合重新搜索公共链。
1. [完成] 核对独立链准备、paired MSA与template装配语义。
2. [完成] 链级内容寻址缓存、完整性检查、single-flight与原子发布；保留whole-target缓存兼容。
3. [完成] 共享链/新链计数、准备数据复用可视化与真实文件流转验证。
4. [完成] 回归、行业依据、最终应用与归档更新。

最新验证：后端156过/1按需skip，十万项另行过；客户端44过；链UI契约8、真实架构5、reference详情12过。源码包更新，服务8765恢复并保留原数据。

## 持续迭代：筛选输入与准备资源准入

用户要求持续迭代，部署仍搁置。上一轮为实质进展（代码/测试/运行应用均已改变）。本轮从当前源码验证出两项缺口：CLI只读取FASTA，固定靶标仍需手工JSONL；CPU准备只有线程/目标水位，没有CPU/内存/磁盘预算准入。

1. [完成] 固定靶标+候选的流式CLI与JSONL、断点上下文绑定。
2. [完成] 浏览器固定靶标模式、少量预览、刷新/失败后的语义校验。
3. [完成] 管理员估计CPU/内存/磁盘预算、领取前等待、可取消的预留与释放。
4. [完成] 资源可视化、组合回归、当前服务与证据、文档源码归档。

不把预算预留当OS实际利用率，不把候选输入预览当全量推理验收。保留完整目标与独立链缓存、模型常驻、混合分发和逐项恢复。

本轮最终：后端171过/1skip，客户端65，固定输入11、预算UI6、当前服务8、详情12。持续目标保持 active，未宣称部署或GPU验收完成。后续优先核查缓存占用和活动引用生命周期，避免长期筛选后磁盘积累。

## 持续迭代：缓存生命周期

上一轮为实质进展。当前源码核查显示：准备制品没有服务端回收目录或引用目录；prepare原子发布到SQLite ready指针有间隙，预测复制与远端打包无维护锁。直接按目录年龄删除会有竞态。

1. [完成] 协作维护读写锁，覆盖准备→ready提交、预测复制及远端打包；新增缓存键索引。
2. [完成] 有界磁盘catalog扫描、受保护引用、清理计划、可恢复隔离/恢复与显式purge。
3. [完成] 异步API与存储页：显式扫描、分页预览、操作结果与字节口径。
4. [完成] 竞态/文件完整性/真实HTTP与浏览器回归、文档和最终源码归档。

主数据只运行只读扫描，不实际隔离或永久删除。隔离目录仍占用磁盘，逻辑字节不冒充文件系统真正可用量增加。部署继续搁置，持续目标active。

本轮：后端217发现/216过/1按需skip，十万条另行通过；客户端65，parser8；storage mock12/真实临时HTTP浏览器7/实际应用只读6，管线只读8通过。独立审查修复同plan并发引用快照互删和扫描完成时CAS误报interrupted。主服务session62600保留5个campaign和2个旧job；主cache只扫描，2个whole/338697逻辑字节/19节点，无隔离或永久删除。持续目标active，部署搁置。

## 持续迭代：大规模结果发布与按需分析

上一轮是实际进展：代码、运行应用、文件/HTTP/浏览器证据均已改变。当前源码显示validation把完整candidate JSON载入并写result.json，详情直接载入整个结果；GC为保证读取有界，对>4MiB结果保守pin。新一轮围绕结果发布索引、PAE外置及按需可视化，避免大规模结果积累后的CPU/内存/网络瓶颈。

1. [完成] 核对PAE格式、发布事务、结果API和浏览器访问路径，固定兼容契约。
2. [完成] 原子发布紧凑结果/可信结构索引，旧结果安全兼容，GC不读取巨矩阵。
3. [完成] 大PAE外置与有界预览/精确区域读取、原始下载；详情和界面按需加载。
4. [完成] 最终全测253发现252过1skip，十万项另过；客户端65/前端parser8，PAE契约13/真实HTTP6/详情12、当前管线8/存储6过；应用、文档与归档更新。

现有数据不做破坏性迁移；性能测量标明合成数据或元数据。仍不部署GPU/公有云资源，持续目标active。

本轮实际进展完成：GPU worker不建立控制端会重建的矩阵，AF3先读summary排名；253后端发现252过1skip（59.46s），十万账本另过（导入7.677s/末页0.124165s）。合成2048²来源77,134,000B、峰值RSS29,982,720B，逐值精确验证；非GPU性能。实际服务51646运行于项目.venv，原5campaign/2job保留，无实际AF3/云部署。持续目标active；下一轮优先检查大批候选的科学评分筛选/排序，避免逐个打开详情找优选。

## 用户新重点：MSA慢阶段与GPU供料

用户指出MSA通常耗时很久。当前源码确认：CPU/GPU阶段已拆分、按链精确缓存已存在；但_assemble_af3严格按链顺序，多个准备worker会先等待同一固定链，并占住整项资源reservation。准备链质量也没有独立只读摘要。部署继续搁置，本轮优先检查此实际缺口，而非继续扩展结果排序。

1. [完成] 确认共享链等待/资源占位的可复现时序，确定不超配的非阻塞调度契约。
2. [完成] busy依赖让出准备slot、候选链先行、失败/取消/lease与缓存一致性验证。
3. [完成] MSA深度/覆盖等只读质量摘要与实际搜索/缓存/等待可视化。
4. [完成] 合成可控搜索与真实HTTP/浏览器验收、文档和当前应用更新；不冒充native搜索基准。

本轮完成：共享依赖让出准备槽位、搜索前pending引用、发布后硬退出恢复、逐链原始MSA QC和浏览器已接线。后端271发现270过1按需skip，十万项另过；客户端66/66；MSA浏览器契约11/真实HTTP6/实际只读4。主服务98824保留5campaign/2job及2个回环参考worker。部署保持搁置；当前无活动goal对象。


## 用户新重点：MMseqs2 CPU/GPU 搜索加速与 AF3 兼容

部署仍搁置。针对搜索本身提供可运行的管理员后端，继承独立链缓存、让出和 QC。按固定版本官方实现核对，不把CF复合物已配对A3M当AF3独立链paired缓存。

1. [完成] 官方MMseqs2/ColabFold/AF3版本与输入、数据库、配对、模板契约核查。
2. [完成] MMseqs CPU/GPU search → CPU native UniProt/template finalize 两段adapter；注册、身份隔离与精确输入验证。
3. [完成] 同节点跨进程GPU互斥、专用搜索GPU与等待让出；GPU仅搜索阶段占用。
4. [完成] 后端选择与AF3策略可视化、受控真实进程/HTTP/浏览器回归、专题与当前服务/归档更新。

本轮完成：实际CPU/directGPU适配器、保留native UniProt/模板、注册profile入口与cache身份、两phase释放设备、进程组/FD恢复、三处策略与四步可视化。后端298发现297过1按需skip；客户端67；新browser10/真实HTTP9；原MSA11/链复用8；主服务52791保留5campaign2job。gpuserver与远端MSA服务留作明确后续，不冒充已托管。

## 2026-10-23 前端功能与体验检查

1. [完成] 实际浏览与并行审核提交、批次、结果和运维操作。
2. [完成] 13组问题修复：草稿/路由/请求一致性/动作反馈/置信度/重连/队列/翻页/焦点与窄屏。
3. [完成] 新专项38项、既有66项回归；主应用只读，5批次2任务保留；部署继续搁置。
4. [完成] 检查报告与证据归档：docs/frontend-ux-review.md。

## 2026-10-23 腾讯云公开部署与个人网站整合

1. [完成] 定位portfolio-fe及现有腾讯云ubuntu@101.43.97.91、benluo.art HTTPS代理。
2. [完成] 可选/foldspace前缀、干净公开只读数据初始化、容器依赖和内存限制。
3. [完成] 腾讯云独立部署，健康/结构/PAE/只读门禁验收。
4. [完成] portfolio中英项目、预览与线上入口，构建/浏览验证后上线；保留已有未提交改动。

## 2026-10-24 持续迭代：批次置信度评分排序与筛选

上轮已明确"下一轮优先检查大批候选的科学评分筛选/排序，避免逐个打开详情找优选"。本轮先核对业界口径：AF3 官方 ranking_score（越高越好，ranked by 官方口径）、AF-Multimer 0.8·ipTM+0.2·pTM、EBI ipTM ≥0.8 高置信 / 0.6–0.8 灰区 / <0.6 可能失败、平均 pLDDT 0–100（官方 output 文档 + EBI 培训 + ColabFold issue 两个独立来源确认）。

1. [完成] 账本 score_* 列（ranking/iptm/ptm/plddt + ranking_metric + score_checked）与迁移；交付时在唯一完成路径提取分数写入。
2. [完成] 旧数据惰性一次性回填：有界 4MiB 读取 compact result，CAS 防重复；retry_failed 清除陈旧分数。
3. [完成] items API `sort=ranking/iptm/ptm/plddt` 降序（NULL 最后）与 `min_*` 阈值白名单校验；export 契约不变。
4. [完成] 批次页"置信度"列：ranking 加粗 + ipTM/pTM/pLDDT 详情 + EBI 分带徽标；排序下拉与 ipTM 阈值快捷筛选（仅有分数时出现）；浏览器契约验证。

本轮：新增后端 test_campaign_scores 8 项通过；全后端 320 发现 OK（1 按需 skip，73.1s）；根 tests 67/67；客户端 campaign_client 通过；分数浏览器契约 6/6、回归 browser_campaign 9/9（campaign f25c8d490322492d9d51e7c847904240，artifacts/campaign-scores-verification.json + 截图）。参考回放口径如实标注：无 ipTM，浏览器验证 pLDDT 排序与 API↔DOM 一致；ranking 与 pLDDT 顺序一致为回放口径巧合不作依据。截图模型级目检因工具超时跳过，DOM 断言已覆盖契约。无 GPU/云部署；演示服务用后即停。下一轮候选：export JSONL 带分数、分带统计汇总。

## 2026-10-24 持续迭代：筛选结果导出携带置信度分数

上轮遗留候选落地。先核对业界惯例（ColabFold batch 的 ranking_debug.txt/scores.json、Boltz 的 confidence.json、AF3 Server ranking_score，两个独立来源）：批量结果的机器可读导出必须携带置信度分数，筛选工作流要能导出选中的子集。当前 export JSONL 只有 metadata 与结构链接，不带分数。

1. [完成] campaigns.py 抽出 parse_score_query 共享校验，items 与 export 同一排序/阈值口径（含非法输入 400）。
2. [完成] backfill_scores 分页回填：seq keyset 前向扫描、干净账本单次计数即出、每页独立短事务；导出快照前驱动 legacy 行写一次补分。
3. [完成] export SELECT 增 score_* 列，行内带 resultScores；支持 sort/min_* 导出筛选后的子集，快照一致性契约不变。
4. [完成] 前端已交付导出链接跟随当前排序与阈值（所见即所得），提示文案标注分数与跟随行为；README 接口行更新。

本轮：后端 test_campaign_scores 增 2 项（分页回填、导出路由排序/筛选/legacy 回填/400）共 10 项通过；全后端 322 发现 OK（1 按需 skip，73.9s）；根 tests 67/67；客户端通过；分数浏览器契约 8/8（新增导出顺序一致 + resultScores + WYSIWYG 链接检查，campaign 5aeee499b0b94cf584b39294311d63a7）、browser_campaign 回归 9/9。导出仍为元数据级一致快照，不含坐标/PAE；参考回放口径同前。演示服务 8973 用后即停。下一轮候选：批次分带统计汇总（高置信/灰区/低置信计数）或目标详情分数趋势对比。

## 2026-10-24 持续迭代：批次置信度分带汇总

上轮候选落地。先核对分带口径（EBI AlphaFold 培训 + AlphaFold DB FAQ 独立两源）：pLDDT 四带 ≥90 很高 / 70–90 置信 / 50–70 低 / <50 很低（AF DB 默认着色带），ipTM 沿用 EBI 界面三带 ≥0.8 / 0.6–0.8 / <0.6。筛选场景需要批次级一眼可见的分布，而不是逐项打开。

1. [完成] get() 分带聚合并入既有 scored 计数单条查询（SUM 条件计数，NULL 自然排除），metrics 增 scoreBands（ipTM 三带 + pLDDT 四带）。
2. [完成] 前端批次面板交付进度条下新增"置信度分布"行：复用分带徽标配色，无分数段自动隐藏；tooltip 标注口径与 legacy 行"首次列出/导出后计入"的边界。
3. [完成] 后端分带计数测试 + 浏览器分布行一致性检查（含无 ipTM 时隐藏该段）。
4. [完成] README 批次管线能力段补分带汇总、排序筛选与跟随筛选导出描述。

本轮：test_campaign_scores 11 项通过（+1 分带）；全后端 323 发现 OK（1 按需 skip，72.1s）；根 tests 67/67；客户端通过；分数浏览器契约 9/9（+1 分布行，campaign 632f13fa4bbb44daa771a55c3df01741）、browser_campaign 回归 9/9。分带为账本聚合，不代表 GPU 吞吐；未评分交付项不属于任何带。演示服务用后即停。下一轮候选：目标详情页置信度分数与逐残基曲线联动摘要，或批次跨样本分数对比视图。

## 2026-10-24 持续迭代：目标详情置信度评分区

上轮候选落地。核对 AF3 Server 结果页惯例（EBI 培训"Interpreting results from AlphaFold Server"+ alphafoldserver.com 两源）：结果页以 ranking_score（源自 ipTM/pTM）排名，ipTM>0.8 高置信、0.6–0.8 灰区，配合 PAE 深查。详情 API 已带 resultScores（迭代 #1 的 _public_item），但检查器面板未渲染——列表有分、详情无分的断点。

1. [完成] renderCampaignInspectScores：排名分（加粗、rankingMetric 口径副注）+ ipTM/pTM/平均 pLDDT，EBI ipTM 三带与 AF DB pLDDT 四带徽标，术语 tooltip 标注口径与"预测置信元数据，不代表实验测定精度"。
2. [完成] 检查器动作区后插入评分区，无分数目标不渲染该段；CSS 复用 facts 布局与分带徽标配色。
3. [完成] 后端 detail 断言补强（store.item 含 resultScores）；浏览器契约新增打开检查器断言评分区存在；README 目标检查描述更新。

本轮：test_campaign_scores 11 项通过；全后端 323 发现 OK（1 按需 skip，73.9s）；根 tests 67/67；客户端通过；分数浏览器契约 10/10（+1 检查器评分区）、browser_campaign 回归 9/9。纯前端渲染 + 既有 API，无后端行为变更；参考回放口径同前。演示服务用后即停。下一轮候选：跨样本/跨候选分数对比视图，或批次交付物对比页。

## 2026-10-24 持续迭代：置信度分布条

上轮候选落地。依据：CASP Prediction Center 用动态图评估预测、模型集分数分布直方图是筛选惯例（Eramian 2006 等）、AF pLDDT 四带着色为公认口径。分布条让"从分布选阈值"一眼可做。按 dataviz skill 全流程执行：形式选择 → 配色按职能分配 → 验证器实测 → mark 规格 → 图例与可达性。

1. [完成] 原分带徽标配色跑 validate_palette 实测不合格（琥珀/橙 ΔE 6.6，正常视觉都难分）——改验证通过的有序色板绿/金/橙/深红（亮度带、彩度地板、CVD、正常地板全过；金色对比度 WARN 由图例文字计数 relief），产品徽标保持原配色不变。
2. [完成] ipTM / pLDDT 各一条 100% 堆叠分布条：段宽按带计数、2px 表面间隙、外端圆角、逐段 title tooltip、aria-label 汇总；带色板 swatch + 标签 + 计数图例行，identity 不靠色 alone。
3. [完成] 浏览器契约 +1：分布条段数与图例 swatch 数同步断言；README 分带描述补分布条。

本轮：分数浏览器契约 11/11（+1 分布条同步）、browser_campaign 回归 9/9、根 tests 67/67、客户端通过、全后端 323 发现 OK（1 按需 skip，72.4s；本轮纯前端）。分布为账本聚合非 GPU 吞吐；截图归档 artifacts/campaign-scores.png，模型级目检工具不可用（本地文件不支持），几何/同步由 DOM 断言覆盖。演示服务用后即停。下一轮候选：PAE 快照进入批次交付物、或跨批次（campaigns 列表）汇总。

## 2026-10-24 持续迭代：批次概览列表

上轮候选落地。依据 Seqera Platform/Tower 等 run 监控惯例（runs 列表显示状态、任务计数、进度，实时刷新）：多批次并存时选择器下拉不足以比较，需要概览列表。列表 API（list→get 全量）已含 counts 与 scoreBands，零后端改动。

1. [完成] ≥2 批次时显示批次概览表：名称（点击切换）· 状态 · 目标 · 已交付(%) · 失败 · ipTM/pLDDT 迷你分布条（tooltip 携带带名与计数）。
2. [完成] campaignBandEntries 单一构造器被面板分布与概览共用，分带口径同源不漂移；焦点恢复覆盖 data-campaign-pick。
3. [完成] 浏览器契约 +1：创建第二批次后表行数=2，点击概览行切换选择。
4. [完成] 修复迭代 #1 HTTP 测试竞态：CampaignScoreHTTPTests 曾 app.start() 启动真实管线 worker，与手工 store.claim 竞争领取（两次在负载下现形为 claim→None）；该类只走 GET 路由，去掉 start() 根治，套件重跑全绿。

本轮：分数浏览器契约 12/12（+1 概览）、browser_campaign 回归 9/9、根 tests 67/67、客户端通过、全后端 323 发现 OK（1 按需 skip，修复后复跑 74.0s；中途一轮 1 error 为上述测试竞态，已根治并复验）。概览为账本聚合轮询数据。演示服务用后即停。另：应用户要求，此前公开演示与置信度工作已按功能分两个英文 commit（ccef98c、bc9b49f）入库。

## 2026-10-24 持续迭代：排名模型切换（三维视图）

置信度筛查线（迭代 #1–#6）已闭环，本轮转向三维视图。依据两源：AlphaFold Server / EMBL 培训（每任务 5 个采样，结果页默认展示排名最高样本，全部采样与各自数据可查看、按 ranking_score 排名）；ColabFold 官方仓库与 AlphaFold2 notebook（ranked_0..4 按 pLDDT/pTM 排名，结构文件 B 因子列即逐残基 pLDDT，每个模型有独立置信度曲线）。检查发现后端已全程携带 rankedModels（rank/name/structureUrl/meanPlddt/ptm/iptm/rankingScore，artifact URL 已注册），但三维视图永远只加载主结构——采样"可下载不可查看"的断点。

1. [完成] viewer-tabline 排名选择器：≥2 采样时列出 排名·样本名·pLDDT·排名分，默认排名 1；切换经 renderMain 复用既有 viewer teardown 干净重建；下载链接跟随当前采样；scope 注明置信度曲线/PAE 仍对应排名 1 主结果。
2. [完成] 非主排名按结构文件 B 因子（即 pLDDT，AF2/ColabFold 约定）以共享四带色板逐残基着色；文件无可用 B 因子（全 0/缺失）回退按链着色，不虚构置信度。
3. [完成] 模型与结果制品表新增"排名分"列（AF3 Server 逐采样展示 ranking score 的惯例）与逐行"三维查看/当前视图"动作；modelIndex 按任务 id 重置，跨任务不残留。
4. [完成] 测试：新增 browser_ranked_models.cjs 契约（模拟多采样 AF3 任务 + 单模型参考任务，6 项：选择器标签与默认值、切换重载几何与下载链接、表格动作切回、单模型无选择器、跨任务重置）；置信度着色 vm 回归 +2（B 因子四带着色、全 0 回退按链）。后端零改动（结构 URL 与分数均已存在）。

本轮：语法检查 8 文件、排名模型契约 6/6、着色 vm 6/6、workspace-ux 离线 5 套件、隔离 8973 分数契约 12/12、批次回归 9/9、冒烟 12 检查（8974，需 CHROME_PATH 指向完整 Chrome，headless-shell 未安装）、根 tests OK、客户端通过、全后端 323 OK（1 按需 skip，72.9s）。workspace_ux_live 本轮未跑：其设计目标是常驻主服务（workers 模式 + 已有完成示例），隔离冷起服务不满足前置（自动种子在无 reference worker 时无法完成），历史绿记录对未改动面仍有效，改动面已由冒烟与离线套件覆盖。模拟 API 契约验证 UI 行为，非新预测或 GPU 性能声明。演示服务用后即停。下一轮候选：PAE 按采样快照、跨采样分数对比视图。

## 2026-10-24 持续迭代：结果制品打包下载

上轮候选落地（交付惯例）。依据两源：AlphaFold Server / EBI 结果页把全部建模结果（各采样 mmCIF + 置信度数据）打包成单个 zip 下载；ColabFold 任务完成自动下载 result.zip（ranked 结构/图/分数）。检查发现单任务制品已逐个可下（结构、PAE、制品表逐文件链接），但用户想离线带走时需逐个点击——补单档案交付。

1. [完成] GET /api/jobs/{id}/archive：复用制品注册表（_register_artifacts 的 registry，排除 __structure__ 路由标记），zipfile 打包为 data_dir 下 tempfile 一致快照后流式发送（沿用 campaign export 的 snapshot-then-stream 模式）；仅 completed（409）、未知任务 404、逐成员仍经 artifact() 做路径解析校验，响应带 attachment job-{id}.zip 与快照 scope 头。
2. [完成] 模型与结果制品面板标题新增"下载全部 zip"：已完成且有制品的任务显示，无制品任务（参考回放单结构）不出现；点击即单次下载整包。
3. [完成] 测试：后端 test_api +2（zip 字节级等于原制品、标记排除；进行中 409 / 未知 404）；浏览器契约 +1（下载事件指向 archive 端点；无制品任务无链接）。README API 表、交付段与测试计数同步。

本轮：语法检查、排名模型契约 7/7（+1 归档）、着色 vm 6/6、workspace-ux 离线 5 套件、隔离 8973 分数契约 12/12、批次回归 9/9、归档真实回放（参考回放任务 completed → 8 成员 zip：P0CG47.pdb、P0CG47_pae.json、.result-artifacts/ PAE 缓存 ×3、input/ ×3；testzip None；application/zip + attachment 头实测）、冒烟 12 检查（8974）、根 tests OK、客户端通过、全后端 325 OK（1 按需 skip，74.9s）。归档为已注册制品的文件快照打包，不代表 GPU 预测吞吐。演示服务用后即停。下一轮候选：PAE 按采样快照、跨采样分数对比视图、任务列表置信度列。

## 2026-10-24 持续迭代：任务列表置信度列

上轮候选落地。依据两源：SWISS-MODEL 结果表每模型带质量分列（GMQE / QMEANDisCo，帮助文档 + Waterhouse 2018 NAR 论文）；AF3 Server 历史列表与结果按置信 ranking_score 排列（EBI Training）。检查发现 /api/jobs 列表摘要在剔除大数组时本就保留 meanPlddt/iptm 标量——"逐个打开任务才能看分数"的扫描断点，零后端改动可补。

1. [完成] 任务表（全部实验 + 最近任务同构造器）新增"置信度"列：已完成任务显示平均 pLDDT（AF DB 四带徽标）与 ipTM（EBI 阈值徽标，复用 campaigns.js 的 campaignScoreBand 全局，同源不漂移）；未评分 / 未完成任务显示占位符，不虚构；tooltip 注明口径与"多采样任务为排名 1 主结果"边界；空行 colspan 同步 6→7。
2. [完成] 存储测试扩展：store.list 摘要保留置信度标量断言（数组仍剔除）。
3. [完成] 浏览器契约 +1：任务列表多采样任务 pLDDT+ipTM 双徽标、参考任务单 pLDDT 徽标、排队任务占位符且无徽标。
4. [完成] README 工作流第 6 项与 test:model-ui 计数（7→8 项）同步。

本轮：语法检查、排名模型契约 8/8（+1 列表置信度）、着色 vm 6/6、workspace-ux 离线 5 套件、隔离 8973 分数契约 12/12、批次回归 9/9、冒烟 12 检查（8974）、根 tests OK、客户端通过、全后端 325 OK（1 按需 skip，76.4s）。真实 HTTP 复验：参考回放完成后 /api/jobs 列表已完成任务均携带 meanPlddt 标量（实测 93.4）；链中该档首跑因自写脚本 heredoc 与管道抢占 stdin 未执行（harness 缺陷非产品缺陷），独立复跑通过并如实记录。徽标为账本置信元数据，不代表实验精度。演示服务用后即停。下一轮候选：PAE 按采样快照、跨采样分数对比视图、任务列表按置信度排序。

## 2026-10-24 持续迭代：按采样置信度曲线

上轮候选落地。依据两源：AF3 Server / EBI 结果页给选中采样各自的置信度图（选中哪个采样看哪个曲线）；AF2/ColabFold 每个排名模型的结构文件 B 因子列即逐残基 pLDDT（MindWalk 指南 + Carugo 2023）。检查发现引擎侧逐采样数组被有意丢弃（_collect_outputs 注释：仅保留 O(models) 标量、远端 worker 不得为丢弃而建 PAE），逐采样 PAE 架构上不取；但选中采样的结构文件本身已在前端加载——曲线可从其 B 因子导出，零后端改动。

1. [完成] bFactorResidueCurve()：按 3Dmol 实测属性（atom.atom 为原子名、b 为 B 因子，探针验证）取每残基一条 CA 记录，跳过侧链原子 / 重复残基 / 非法值 / 其他链污染；文件无可用 B 因子（全 0/缺失）返回 null，绝不虚构曲线。
2. [完成] loadStructure 完成后对非主排名采样做置信度面板原地替换（:not(.pae-panel) 消歧），标题注明"曲线由结构文件 B 因子（pLDDT 惯例）导出"；switchViewerModel 先清曲线防跨采样残留；scope 注更新为"曲线/着色按此采样，PAE 仍为主结果"。
3. [完成] 修复 #7 引入的测试夹具缺陷（本轮两次失败后按规程探针定位）：compact 模板 PDB 行列位错乱，3Dmol 列式解析把 B 因子与坐标读成 0——即 #7 浏览器夹具一直静默落入按链回退、B 因子路径从未在浏览器端真实生效。改为列位精确 ATOM 记录（B 因子列 61–66）并加注释防回归。
4. [完成] 测试：vm +2（曲线取值：侧链/重复/非法/跨链过滤；全 0 返回 null）；浏览器契约 +1（切采样后面板显示 B 因子导出曲线 57.2 并带标注，切回排名 1 恢复主曲线 81.0）；README 第 5 项与 test:model-ui 计数（9 项）同步。

本轮：语法检查、排名模型契约 9/9、着色 vm 10 检查（+2）、workspace-ux 离线 5 套件、隔离 8973 分数契约 12/12、批次回归 9/9、真实 B 因子可用性检查（参考回放结构 229 CA 全部 B 因子有效，列 61–66 实测）、冒烟 12 检查（8974）、根 tests OK、客户端通过、全后端 325 OK（1 按需 skip，71.0s）。曲线为结构文件携带的置信元数据，非 GPU 吞吐或实验精度声明。演示服务用后即停。下一轮候选：跨采样分数对比图、任务列表置信度排序、导入任务的置信度对齐提示。

## 2026-10-24 持续迭代：任务深链与 URL 路由

上轮候选落地。依据两源：SWISS-MODEL 交互工作区按 UniProt accession 参数化的稳定结果 URL；AF DB 每条结构一个公开稳定 URL（2.6 亿+ 条目可分享）。检查发现 selectJob 固定把 hash 写成 #studio——任务无法通过 URL 分享或收藏，公开演示也无法直链某个结构。

1. [完成] jobIdFromHash 解析 #job/{id}；selectJob 把 URL 写成 #job/{id}（地址栏始终对应当前任务）；hashchange 监听先处理 job 分支（selectJob 带 selectionRequest 竞态守卫，前进/后退切换任务安全），视图分支不变；navigate 写视图 hash 时 job 分支自然跳过。
2. [完成] 初始化：深链 id 优先于 localStorage 恢复；未知 id 回退最近任务并 toast 提示，不出现空白界面；页内 hash-only 改到未知 id 由 selectJob 404 toast 承接（不崩溃，当前视图保留）。
3. [完成] 测试：新增 tests/browser_deeplink.cjs 真实服务端到端（自建参考回放任务；4 项：深链直开含结构加载、表格选择跟随 URL、浏览器后退恢复、未知 id 回退）；排名模型契约改由 #job/job-m 启动并 +1 检查（hash 保留）→ 10 项。本轮两次失败均按规程定位：① 新服务无任务（先有鸡先有蛋）→ 测试自建目标；② goto 仅 hash 差异为同文档导航不重载 + 失败路径未关浏览器导致 node 挂起 → 加 query 强制整页导航、finally 关闭。
4. [完成] README 工作流第 2 项与验证段（test:model-ui 10 项、test:deeplink 用法）同步。

本轮：语法检查、排名模型契约 10/10、着色 vm 10 检查、workspace-ux 离线 5 套件、隔离 8973 分数契约 12/12、批次回归 9/9、深链端到端 4/4、冒烟 12 检查（8974）、根 tests OK、客户端通过、全后端 325 OK（1 按需 skip，68.1s）。深链为前端路由行为，无新增数据面或部署。演示服务用后即停。下一轮候选：任务列表置信度排序、跨采样分数对比图、导入任务置信度对齐提示强化。

## 2026-10-24 持续迭代：任务列表置信度排序

上轮候选落地。依据两源：NCBI BLAST 结果表点击列头按 bit score / E-value / percent identity 排序（Geneious 手册与 WU BLAST 教程均确认此惯例）；SWISS-MODEL 模型列表按 GMQE/QMEAN 质量分排序（迭代 #9 已引）。检查发现置信度列只能"看"不能"排"——大批次后想先看高分结构需手动翻页，补齐列的完整语义。

1. [完成] 全部实验表头置信度列可点击：已评分完成任务按平均 pLDDT 降序在前、未评分完成任务居中、非完成任务居后（时间序保留为稳定排序的 tie-break）；aria-sort 标注排序状态，tooltip 注明 BLAST 分值列排序惯例；最近任务紧凑表保持纯时间序不受影响。
2. [完成] sortedJobsForTable 纯函数（拷贝后排序不突变源数组），排序只作用于渲染层数据；事件用 document 级委托绑定，表格局部刷新（refreshJobsTable）后无需重绑。
3. [完成] 契约 +1：默认时间序 → 点击排序 → 顺序断言 [job-m, job-r, job-q] + aria-sort=descending → 再点还原。本轮一次失败按规程定位：为让默认序与置信度序不同重排了 mock 数组，但 detail 夹具按索引展开 jobs[0]/jobs[1] 导致记录串号——改为按 id 查找展开，与顺序解耦。
4. [完成] README 第 6 项与 test:model-ui 计数（11 项）同步。

本轮：语法检查、排名模型契约 11/11（+1 排序）、着色 vm 10 检查、workspace-ux 离线 5 套件、隔离 8973 分数契约 12/12、批次回归 9/9、深链端到端 4/4、冒烟 12 检查（8974）、根 tests OK、客户端通过、全后端 325 OK（1 按需 skip，75.5s）。排序为前端展示层行为，不改变存储或 API 顺序。演示服务用后即停。下一轮候选：跨采样分数对比图、导入任务置信度对齐提示、PAE 视图增强。

## 2026-10-24 持续迭代：采样排名分对比条

上轮候选落地。依据三源：ColabFold 原生 ranking plot（所有模型 ipTM/pTM 一图对比）、AF3 Server / EBI 结果解读（按 ranking_score 排名、逐采样置信度展示）、AF3 output.md（ranking_scores.csv 逐采样分数）。检查发现各采样分数只在下拉与表格里以数字形式散落，缺少 ColabFold 那种"一眼看出首名是否断层"的对比视图。

1. [完成] 多采样任务（≥2 个已评分采样）在"模型与结果制品"面板顶部渲染横向对比条：首选排名分（≥2 个采样有 rankingScore 时），否则回退平均 pLDDT（单链排名惯例）；标注"首名领先 X"，措辞中性不设硬阈值（分差越大择优越可靠，接近则需谨慎对比）；行 title 提示含样本名与 pLDDT。
2. [完成] 可视化遵循惯例：全条同色系（产品 --teal，单色表数量不表身份），当前查看采样以不透明度与加粗状态高亮（状态而非排名着色）；值标签右对齐等宽字体；单采样任务与参考回放任务不渲染。
3. [完成] 契约 +1（12 项）：对比条存在性、首名领先 0.232、当前高亮值 0.842、宽度递减、切换采样后高亮移至排名 2、单模型任务无对比条；截图人工核对布局无碰撞。
4. [完成] README 第 5 项与 test:model-ui 计数（12 项）同步。

本轮：语法检查、排名模型契约 12/12（+1 对比条）、着色 vm 10 检查、workspace-ux 离线 5 套件、隔离 8973 分数契约 12/12、批次回归 9/9、深链端到端 4/4、冒烟 12 检查（8974）、根 tests OK、客户端通过、全后端 325 OK（1 按需 skip，73.3s）。后端套件两次红均为验证脚本调用方式错误（-t backend 破坏可导入性 / 错误工作目录下 -s tests），按 README:150 规范调用复绿 325 OK，产品无回归；纯前端展示层，无存储或 API 变更。下一轮候选：多链界面（per-interface）置信度摘要、导入任务置信度对齐提示。

## 2026-10-24 持续迭代：链间界面置信度表

上轮候选落地。依据三源：EBI AF3 Server 结果解读页（chain_ptm / chain_iptm 为 [num_chains] 数组，chain_iptm 即该链与其余链界面的平均置信度）、alphafoldserver.com 官方指南（逐链 pTM / 逐链对 ipTM 展示）、Dunbrack 2025（链级均值可能掩盖非对称界面）。检查发现多链任务只显示整体 iptm，缺少 AF3 Server 的逐链界面口径。

1. [完成] 后端解析：stream_confidence（流式路径，重复字段拒绝、0–1 数值校验、64 链上限+警告，与 plddt 同级校验）与 parse_confidence（小文件/AFDB 回放路径）均提取 chain_ptm / chain_iptm → chainPtm / chainIptm；原始 JSON 仍为科学记录源。
2. [完成] 存储边界：store.list() 摘要剔除 chainPtm / chainIptm 数组（与 plddt 同策略），详情读取保留；契约测试同步固化（数组剔除 + 详情保留断言扩展到新字段）。
3. [完成] 前端：右栏新增"链间界面置信度"面板（≥2 链且有链级分数才渲染）：逐链 pTM 数值 + 平均界面 ipTM 徽标（复用 campaignScoreBand 的 EBI 阈值分带），提示注明 AF3 chain_iptm 口径且非对称界面建议结合 PAE 判断（Dunbrack 提示，不虚构阈值）。
4. [完成] 契约 +1（13 项）：多链参考任务渲染两行（0.82/0.71 灰带、0.55/0.48 低带）、口径提示存在、单链多采样任务不渲染；独立 mock 截图人工核对布局。

本轮：语法检查、排名模型契约 13/13（+1 链间置信）、着色 vm 10 检查、workspace-ux 离线 5 套件、隔离 8973 分数契约 12/12、批次回归 9/9、深链端到端 4/4、冒烟 12 检查（8974）、根 tests OK、客户端通过、全后端 326 OK（+1 AF3 链向量语义测试，1 按需 skip，77.2s）。链级数据仅随主结果（与 PAE 同范围），不进逐采样标量记录（保持 O(models) 纪律）。下一轮候选：低置信区域淡化切换（AF DB / PDBe-KB 口径）。

## 2026-10-24 持续迭代：低置信区域显示切换

上轮候选落地。依据三源：AF DB FAQ（pLDDT<50 区域常为无结构带状、不应解读，50–70 需谨慎）、PDBe-KB 对比工具（查看器默认 <70 低不透明度显示）、PyMOL 惯例（b<50 选择后隐藏）。检查发现查看器只能"看色"，无法按业界惯例淡化/隐藏低置信区域以聚焦可靠部分。

1. [完成] 工具栏新增"低置信显示"循环开关：关 → 淡化 pLDDT<70（不透明度 0.18，PDBe-KB 口径）→ 隐藏 <50（移除该子集表示，PyMOL 惯例）；仅 Cartoon / Ball & stick 生效，Surface 模式与无逐残基置信度时不切换并 toast 说明，开关文案始终如实反映当前状态。
2. [完成] 选择集构造：排名采样读 B 因子（AF 惯例），主排名按残基 pLDDT 以着色器同源身份规则映射；无法映射到原子、或子集覆盖全部原子（视图会被清空而非聚焦）时返回空并提示；未匹配置信度的原子不受影响，不虚构。
3. [完成] 实现前先探针验证 3Dmol 语义：函数选择器被忽略（setStyle/selectedAtoms 均按全体处理）、v.hide 不存在——改用对象 spec {chain,resi:[...]}（探针证实选择性生效）+ 空样式移除表示作为隐藏机制；两击截图探针字节相同触发诊断：插桩证实状态正确变化（0.18 恰好落在 b<70 原子、隐藏后恰 4 个无 cartoon），headless WebGL 画布导出读旧缓冲属捕获工具限制，非功能缺陷。
4. [完成] 契约 +1（14 项）：关→淡化→隐藏→关 三态循环的逐原子样式断言 + 无置信度任务 toast 不切换。

本轮：语法检查、排名模型契约 14/14（+1 低置信切换）、着色 vm 10 检查、workspace-ux 离线 5 套件、隔离 8973 分数契约 12/12、批次回归 9/9、深链端到端 4/4、冒烟 12 检查（8974）、根 tests OK、客户端通过、全后端 326 OK（1 按需 skip，77.3s）。纯前端展示层，无存储或 API 变更。下一轮候选：导入任务置信度对齐提示、PAE 界面子块均值。

## 2026-10-24 持续迭代：链对界面 PAE 均值

上轮候选落地。依据三源：Zhu et al. 2023 Bioinformatics（⟨PAE⟩_int = 链对间残基对的 PAE 均值，AF-Multimer 界面评估口径，https://doi.org/10.1093/bioinformatics/btad352）、ipSAE 预印本 Park et al. bioRxiv 2023（按链对从 PAE 矩阵导出界面分数，https://www.biorxiv.org/content/10.1101/2023.09.20.558044v1）、EBI Training「Interpreting AlphaFold results」PAE 页（PAE 为残基对相对位置的置信度，链间非对角块低值即界面相对排布可靠，https://www.ebi.ac.uk/training/online/courses/alphafold/inputs-and-outputs/evaluating-alphafolds-predicted-structures-using-confidence-scores/pae-a-measure-of-global-confidence-in-alphafold-predictions）。检查发现迭代 #14 的链间面板只有逐链 pTM / chain_iptm 标量，链对间的 PAE 界面块仍需逐格目测——补每对链的界面 PAE 均值。PAE(x,y)≠PAE(y,x)，均值对两个方向块同时累计（Zhu et al. 2023 口径）。

1. [完成] result_artifacts._interface_pae_means：索引期对已发布 float64 PAE 二进制单次流式逐行读取（内存保持 O(chains²)），按无序链对累计两个方向链间块的均值产出 result.interfacePae；非有限值跳过、无可用单元的链对省略。
2. [完成] 边界如实：仅 2..64 条不同链且矩阵 ≤4,000,000 单元时计算，超限跳过并附警告（单链任务不产出也不警告）；parsers.parse_confidence 内联 JSON 路径同口径镜像，token_chain_ids 与矩阵不对齐或链 ID 非字符串时不产出。
3. [完成] store.list() 摘要剔除 $.result.interfacePae（与 pae / chainPtm 同策略），详情保留。
4. [完成] 前端：链间界面置信度面板内逐链对标签（A↔B 界面 PAE 3.2 Å，.pae-interface-chip），tooltip 注明 ⟨PAE⟩_int 双向块均值口径，PAE 非对称时方向差异以矩阵为准。

改动文件：backend/result_artifacts.py、backend/parsers.py、backend/store.py、web/app.js、web/styles.css、backend/tests/test_result_artifacts.py、backend/tests/test_api.py、tests/browser_ranked_models.cjs、README.md（工作流第 6 项一句话 + test:model-ui 计数 14→15 项）。

验证计划：语法检查、排名模型契约 15/15（+1 界面 PAE 标签）、着色 vm 10 检查、workspace-ux 离线 5 套件、隔离 8973 分数契约 12/12、批次回归 9/9、深链端到端 4/4、冒烟 12 检查（8974）、根 tests OK、客户端通过、全后端 327 OK（1 按需 skip）。

验证结果：全链路重跑九层全绿（23:21–23:24）：语法 OK；排名模型契约 15/15；着色 vm 10；workspace-ux 离线 5 套件 OK；隔离 8973 分数契约 12/12、批次回归 9/9、深链端到端 4/4；冒烟 12（8974）；根 tests OK；campaign_client 通过；全后端 327 OK（1 按需 skip）。如实记录：初跑 T8 红——axis_data 守卫修复落盘（约 23:16）晚于该进程导入时刻（23:15:56），进程按旧字节码跑出修复前同款 3 errors；守卫确认在位（result_artifacts.py:329，AF3 confidence 含 pae 无 token axes 时 axis_data 为 None 的 #16 引入缺陷，be-tests 子代理套件复现 + 主线程定向复验 4/4 修复）后整链重跑取证通过。

## 2026-10-24 持续迭代：PAE 链边界分隔线

上上轮候选落地。依据三源：ChimeraX `alphafold pae` 官方文档（dividerLines 选项默认开启，多链预测在 PAE 图上画线界定链的起止，并如实注明线可能遮挡个别链末端残基、可关闭，https://www.cgl.ucsf.edu/chimerax/docs/user/commands/alphafold.html）、PAE Viewer webserver（Elfmann & Stülke 2023，按链标签分段 PAE 矩阵，https://pmc.ncbi.nlm.nih.gov/articles/PMC10320053/）、EBI Training PAE 解读页（对角块为各链域内置信、链间子块看相对排布，https://www.ebi.ac.uk/training/online/courses/alphafold/inputs-and-outputs/evaluating-alphafolds-predicted-structures-using-confidence-scores/pae-a-measure-of-global-confidence-in-alphafold-predictions）。检查发现 PAE 查看器有界预览/局部窗口已读矩阵原始值，但多链任务的链边界仍需逐格目测 token 索引——补链边界分隔线。

1. [完成] 前端 pae-viewer：spec() 校验描述符 axisMetadata.token_chain_ids（axisKind=token、长度与 rows=cols 对齐、非空字符串≤128）得 chains；无元数据不猜链序。
2. [完成] 绘制：采样/精确窗口相邻索引链 ID 变化处置 1px DOM 分隔线（绝对定位百分比，不碰画布像素、可断言可访问）；窗口内单一链或无可用边界不画；链数 2..128 之外不画。
3. [完成] 诚实口径：默认开启、可一键切换（aria-pressed），方法注注明线可能遮挡个别链末端残基（ChimeraX 文档同款提示）与采样下短链边界可能未被显示。
4. [完成] 契约 +3（13→16）：预览边界位置与测试侧独立重算逐像素对齐（±1e-3）、精确 64×64 瓦片跨界位置恰 50%、窗口内单链隐藏、无 token 元数据不渲染且隐藏开关。

改动文件：web/pae-viewer.js、web/styles.css、tests/browser_pae_lazy.cjs、README.md（工作流第 6 项一句）。

验证计划：语法检查、PAE 契约 16/16、排名模型契约 15/15（回归）、workspace-ux 离线 5 套件、隔离 8973 分数契约 12/12、批次回归 9/9、深链端到端 4/4、冒烟 12 检查（8974）、根 tests OK、客户端通过、全后端 327 OK（1 按需 skip）。

验证结果：九层链路全绿（23:36–23:41）：语法 OK；PAE 契约 16/16（13→16，+3 链边界检查）；排名模型契约 15/15 回归通过；workspace-ux 离线 5 套件 OK；隔离 8973 分数契约 12/12、批次回归 9/9、深链端到端 4/4；冒烟 12（8974）；根 tests OK；campaign_client 通过；全后端 327 OK（1 按需 skip，76.3s）。独立探针几何复核：DOM 分隔线 CSS 位置与画布颜色跃变像素对齐（109.5/220=49.78%，±0.5px），线宽恰 1px、白色 0.85 不透明度加 0.5px 深色描边，深/浅数据块上均可见，开关按钮与 aria-pressed 正常。开发期三修如实记：契约初跑暴露 CSSOM 百分比 6 位有效数字序列化（断言改数值容差）、paintOverlay 漏 return（链边界方法注未附，自查定位）、跨结果缓存 key 切换后无自动绘制（测试改显式点击加载）。

## 2026-10-24 持续迭代：导入置信度对齐守卫

上轮候选落地。依据三源：ChimeraX `alphafold pae` 官方文档（PAE 轴按索引对应关联模型的残基，PAE file 子命令在维度与模型不匹配时拒绝关联，https://www.cgl.ucsf.edu/chimerax/docs/user/commands/alphafold.html）、AlphaFold3 `output.md`（token_res_ids 定义 PAE 轴与残基 token 的一一对应语义）、PAE Viewer webserver（Elfmann & Stülke 2023，链标签必须与结构一致才可分段，https://pmc.ncbi.nlm.nih.gov/articles/PMC10320053/）。检查发现导入路径 pLDDT 已有长度守卫（不匹配不赋值并警告），但 PAE 矩阵维度与结构残基数无校验——错配矩阵会静默挂接，PAE 查看器随后把矩阵行列错误地解释为该结构的残基位置。补导入期 PAE 对齐守卫。

1. [完成] server.import_structure：parse_confidence 后校验 PAE 维度，N×N ≠ 解析残基数时弹出 pae 与 interfacePae（矩阵派生量）不挂接，附警告说明维度与轴无法对齐、原始 confidence JSON 保留下载；对齐时照常挂接（大矩阵外部化、小矩阵内联的既有路径不变）。
2. [完成] pLDDT 长度守卫既有行为保持不动；>2000 token 上限警告路径不变（无双重警告——pae 键已缺省）。
3. [完成] 测试扩展 test_import_confidence_alignment_and_mismatch：2×2 PAE + token_chain_ids 导入 1 残基结构 → pae=None、无 interfacePae / paeArtifact、警告含「axes would not align」；对齐 1×1 → 矩阵保留 [[1.5]] 供查看器内联读取。
4. [完成] README 第 7 项补对齐校验与 ChimeraX 拒绝关联惯例说明；警告经既有 error-banner 展示（已转义）。
5. [完成] 如实记：守卫上线即揪出既有夹具缺陷——test_proxy_paths 挂载路径测试用 1 残基 PDB 配 129×129 PAE（旧代码静默挂接错配矩阵，把缺陷当特性用）。夹具改为 129 残基对齐结构（PDB129，按原 ATOM 列格式逐字符校准；初版 serial 域差一列被解析器拒绝、二次修正），挂载路径与不对称数值、瓦片断言全保留。

改动文件：backend/server.py、backend/tests/test_api.py、backend/tests/test_proxy_paths.py（夹具对齐修复）、README.md（第 7 项一句）。

验证计划：py_compile、定向导入测试、后端全测 327、根 tests、campaign_client、PAE 契约 16/16、排名模型契约 15/15、workspace-ux 5 套件、隔离 8973 分数 12/12、批次回归 9/9、深链 4/4、冒烟 12（8974）。

验证结果：十层链路全绿（23:55–23:59）：py_compile OK；定向导入测试 2/2；PAE 契约 16/16；排名模型契约 15/15；workspace-ux 5 套件 OK；隔离 8973 分数 12/12、批次回归 9/9、深链 4/4；冒烟 12（8974）；根 tests OK；campaign_client 通过；全后端 327 OK（1 按需 skip）。如实记两次红：①初跑 T10 的 test_proxy_paths 2 errors 系守卫按设计揪出夹具缺陷（见第 5 条），夹具对齐修复后整链重跑；②重跑 T10 的 test_mmseqs_af3_runner 心跳超时测试 1 failure 与本迭代 diff 无交集（导入路径不触 mmseqs 运行器），隔离复跑 12/12 OK + 整层单独复跑 327 OK（84.1s），判负载时序抖动。安全 grep 干净。

## 2026-10-25 持续迭代：每对链 ipSAE 界面置信度（Dunbrack 2025 / AFDB 口径）

上上轮候选（界面高置信接触对）落地前重新核源，发现 ipSAE 语义已演进：2023 预印本的 Cβ≤5Å 定义被 Dunbrack 2025 同行评审公式取代——纯 PAE、无原子距离项，恰与本产品 PAE 二进制 + token_chain_ids 流式管线同构，解析器「只存 CA」的约束对本迭代无影响。依据四源：Dunbrack "Rēs ipSAE loquunt"（PMC11844409，Eq. 14-16：逐对齐残基统计 PAE<cutoff 残基对的 TM 式均值、d0=1.24∛(L−15)−1.8（L<27 取 1.0）随合格残基数缩放、两方向取最大）、AlphaFold DB FAQ（EBI，ipSAE 已为 AFDB 展示指标，PAE<10 Å 且 Cα–Cα<15 Å，解读分带 ≥0.8 很高/≥0.7 较可信/≥0.6 谨慎/<0.6 不可靠）、DunbrackLab/IPSAE GitHub（per-residue 输出 d0res 逐残基变化佐证 d0 口径）、ProteinIQ（独立实现，默认 PAE 截止 10 Å）。设计决策：采用论文公式（PAE<10 Å 截止、无距离限制——AFDB 的 15 Å 距离限制需 token↔残基对齐，索引期不可总验证，README 明示口径差异）；ChimeraX alphafold interfaces（任意原子 ≤4 Å + PAE 较低方向值 ≤5 Å + ≥10 对判 possible binder，rbvi 官方文档 + AlphaFold prospecting 教程页 + Trac #17749 三源已核）保留为后续迭代候选。

1. [完成] 后端内核：parsers.py 增 IPSAE_PAE_CUTOFF=10.0 与 ipsae_row_score()（单对齐残基贡献：合格值均值 TM 式项、d0 随合格数缩放、无合格返回 None）；parse_confidence 小矩阵路径在 interfacePae 同一守卫内产出 result.ipSae=[{a,b,value}]（全链对、无接触=0、round 4 位）。
2. [完成] 流式路径：result_artifacts.py 增 _interface_ipsae()（行式读 float64 二进制一遍、内存 O(chains²)），与 interfacePae 同条件集成（distinct≥2、≤MAX_CHAINS、≤4M 格）；超限诚实跳过并复用既有警告。
3. [完成] 契约补齐：server.py 导入失配守卫同步 pop ipSae；store.list() 剥离 $.result.ipSae（detail 保留）。
4. [完成] 前端：renderChainConfidence chips 追加 ipSAE 值并按 AFDB 分带着色（ipsae-high/mid/low/poor，styles.css 四色），title 注明口径与分带；旧数据（无 ipSae）chip 不追加项，渲染兼容。
5. [完成] 测试：test_result_artifacts 新增 ipSAE 契约（3Å→0.1 精确值、30 合格过 d0 公式 0.1496、方向取 max 0.5 vs 1/82、无接触=0、单链/未对齐不产出、parse_confidence 双路径一致）；test_api 失配断言 + store 剥离数组加 ipSae；browser_ranked_models 加 ipSae fixture 与 ipSAE 0.85/分带断言（15→16 项）；README 第 6 条与 test:model-ui 计数同步。

验证计划：py_compile → 定向后端（test_result_artifacts/test_api）→ 根 tests → browser_ranked_models → browser_pae_lazy → browser_campaign_scores → browser_campaign（需 STUDIO_URL 隔离服务）→ npm run test:workspace-ux → 全量后端 → 安全 grep。
验证结果：链 t1–t10 全绿（test_result_artifacts 17 项、test_api 19 项、browser_ranked_models 16 项、pae_lazy 16 项、workspace-ux 5 套件、全量后端 328 OK / 1 skip / 76.2s）；t7/t8 首跑红为链脚本漏设 STUDIO_URL（套件默认打 8765 无服务器，ERR_CONNECTION_REFUSED，未触达应用代码），按既有隔离服务器规程（PROTEIN_STUDIO_PORT=8973 + 临时数据目录、用后即停、主端口 8765 不动）补跑 campaign_scores 12/12、campaign 9/9 全绿；安全 grep 命中均为既有项（.task-actions 类名含 "sk-" 子串、app.js 既有模板渲染 innerHTML 赋值，新增插值全部经 escapeHTML/toFixed），判定 CLEAN。

## 2026-10-25 持续迭代：每对链高置信界面接触残基清单

#19 落地后继续深化界面分析：从链对级分数下沉到残基级清单。依据四源：AlphaFold DB FAQ（EBI，ipSAE 对口径明示「PAE < 10 Å 且预测结构内距离 < 15 Å 的残基对」）、Dunbrack 2025（PMC11844409，AFDB 变体的距离限制描述）、ProteinIQ（Cα–Cα 距离阈值默认 15 Å 的独立实现）、ChimeraX alphafold interfaces 官方文档 + AlphaFold prospecting 教程页（输出形态先例：置信对计数 + 每链参与残基汇报，rbvi.ucsf.edu/chimerax/data/afbatch-jan2024）。设计决策：距离用 Cα–Cα <15 Å（解析器恰每残基存一个 CA，AFDB ipSAE 同口径；ChimeraX 任意原子 ≤4 Å 需全原子、本产品不猜）；PAE 取两方向较低值（ChimeraX maxPae 同惯例）；行↔残基对齐只认 residue 轴且行数==残基数，token 轴（AF3 多 token 残基）不猜测、不产出（README 明示）；超 512 段/侧诚实截断并附警告。

1. [完成] 纯内核 parsers.interface_contacts(rows, residues)：15 Å 网格 O(n) 找跨链 CA 邻居，单遍 PAE 行查值，min(双向 PAE)<10 Å 判置信，按链对聚合 {a,b,pairs,resA,resB}（含 0 起闭区间压缩、截断标志）；自捕 pairs 双计 bug（无序对两方向只计 i<j 一次）并修复。
2. [完成] engine 路径：result_artifacts 增 _iter_pae_rows（行式产出行）与 attach_interface_contacts（status=available、axisKind=residue、rows==len(residues) 三守卫），engine 顶层模型 join 后调用。
3. [完成] 导入路径：server.py 对齐内联矩阵同口径计算（#18 守卫已证对齐，≥2 链才算）。
4. [完成] 契约：store.list() 剥离 $.result.interfaceContacts（detail 保留）；前端链间置信度面板增 .pae-contact-row（1 起结构序号区间、ChimeraX 式参与残基汇报、title 注口径），无该字段的旧结果渲染不变（含 AF2 残基轴无 token_chain_ids 时仅接触清单亦有面板的早退守卫修正）。
5. [完成] 测试：内核纯函数四情形（近距 2 对/方向 min 单对/远距空/600 段截断 512 上限）、attach 对齐守卫（行数不符与 token 轴均 no-op）、导入二聚体端到端（interfaceContacts 精确断言）、store 剥离、browser_ranked_models fixture+区间渲染断言（16→17 项）；README 第 6 条与计数同步。开发中红跑两次如实记录：测试预期 1 起序号换算错（97–110→98–110）、内核 pairs 双计（先写断言前自审发现）。

验证计划：同 #19 十层链（STUDIO_URL 隔离服务器直接烘入脚本）。
验证结果：t1–t10 全绿（test_result_artifacts+test_api 38 项、browser_ranked_models 17 项、pae_lazy 16 项、campaign_scores 12/12、campaign 9/9、workspace-ux 5 套件、全量后端 330 OK / 1 skip / 75.4s）；SEC-GREP CLEAN（新增插值全部经 escapeHTML/整数格式化）。

## 2026-10-25 持续迭代：3D 视图界面接触残基高亮

#20 已产出每对链高置信接触参与残基清单（interfaceContacts），本迭代把清单落到 3D 视图：界面残基以强调色棍状叠加显示，PyMOL 「show sticks, byres … within N of」惯例（界面残基以 sticks 强调）。四源依据：Medium PyMOL docking 教程（interface residues sticks 强调）、r/bioinformatics 实践（contacts 残基不同色 sticks 显示）、pymol.org 官方 Selection Operator 表（byres/within）、Oppenheimer PyMOL 博客 InterfaceResidues 脚本。设计决策：前端只渲染后端已算好的区间、绝不自行推距离；仅主模型（区间索引顶层模型残基，采样是另一结构）；3Dmol addStyle（官方核心 API，叠加式表示）叠在 cartoon 上；Surface 模式不参与（与低置信切换同守卫，点击 toast 提示）。

1. [完成] 前端 web/app.js：state.iface；renderStudio 增 ifaceData（viewerModelInfo(job).index===0 且 interfaceContacts 非空才渲染按钮）；#iface-toggle（title 注明 PyMOL 惯例与口径、前端不猜距离）；interfaceContactSelection()（主模型守卫、区间钳制 0..len-1、链 trim 兜底 'A'、整数 residueNumber 才收，按链分组 {chain,resi[]}）；applyViewerStyle 尾部 addStyle stick{radius:.18,color:'#f0863c'}（surface 不参与）；click 绑定（surface 拦截 toast、切 state.iface、重渲样式）。
2. [完成] 测试 browser_ranked_models.cjs：job-r fixture 补带 residueNumber 的 residues 数组（此前空 residues 走 fallback 无残基号、高亮选不中原子；resB [[4,29]] 钳到索引 4–9 → A 链 5/6 号残基命中 3D 原子，B 链无原子无副作用，#20 区间文本断言不动）；断言：job-m 采样视图与无接触任务 #iface-toggle 不存在、job-r 按钮存在且「关」→点击「高亮」→selectedAtoms 中 resi≥5 全部 style.stick.color==='#f0863c' 且 resi<5 无 stick→再点回「关」全清（17→18 项）；README test:model-ui 计数与清单同步。

验证计划：同 #20 十层链（STUDIO_URL 隔离服务器烘入脚本）。
验证结果：t1–t10 全绿（全量后端 330 OK / 1 skip / 74.0s；browser_ranked_models 18 项首跑即绿；campaign_scores 12/12、campaign 9/9）。链内 SEC-GREP 因 BSD grep 无 -P 报错落入 CLEAN 分支为假阴性，手动 diff-scoped 复扫确认 CLEAN（新增插值全部 escapeHTML/textContent/整数格式化）。

## 2026-10-25 持续迭代：PAE 热图悬停残基身份与联动高亮

#21 后继续补齐 PAE 图交互短板。业界现状四源：Jalview 官方帮助（悬停矩阵显示值域 tooltip 且联动视图中高亮对应 3D 位置、点击选中行列）；PAE Viewer webserver（PMC10320053，悬停/点击残基对联动 3D+序列；打分行残基青色、对齐列残基橙色双色区分——优于 AFDB 两区间同色的方案；选中区下方数值化汇报）；ChimeraX 工单 #17112（拖框对结构两部分 magenta/lime 双色，用户实测确认）；EBI AFDB 官方培训页（PAE 图与 Mol* 联动为标配）。设计决策：沿用 Jalview 的 hover 即联动（click 保持既有「读局部窗口」契约不动，避免破坏 #16/#17 测试）；双色采用 PAE Viewer 青/橙；对齐诚实度与 #20 同标准——只有轴与残基可证对齐才联动（descriptor 必须明示 residue 轴且行数==残基数；inline 矩阵经 #18 导入守卫验证；token 轴只标注链或纯索引，绝不猜残基）；仅主模型（采样为另一结构）；Surface 不参与。

1. [完成] web/pae-viewer.js：residueIdentity() 守卫（token→null；axisKind 非 residue 且非 inline→null；长度必须行==列==残基数）；mousemove tooltip 追加「行残基 链:号 氨基酸 · 列残基 …」，token 轴退化为「行链 A · 列链 B」；residue 对齐时调用 window.setPAEHover({row,col})；mouseleave 清联动并还原 paint() 记录的模式化提示语（session.tip）；stop() 挂载切换时清联动。
2. [完成] web/app.js：模块级 paeHoverPair + window.setPAEHover（key 去重——同一格 mousemove 不重绘；序列条 .pae-hover-row/.pae-hover-col 类管理）；applyViewerStyle 尾部悬停块（主模型 + 非 surface 守卫；行残基球棍 #22c4cf 青、列残基 #f0863c 橙、整数 residueNumber 才收）；styles.css 两类描边样式。
3. [完成] 测试 browser_pae_lazy（16→18 项）：token 负例（无残基身份、序列条零高亮）；对齐 inline 正例（tooltip 精确断言 行 2 / 列 1 · 3.5 Å · 行残基 A:2 D · 列残基 A:1 C；序列条两类各 1；移出画布清除）；3D 双色原子断言（waitForFunction：resi=2 全原子 sphere #22c4cf、resi=1 全 #f0863c、其余无 sphere；移出后全清）。

验证计划：同 #21 十层链。
验证结果：pae_lazy 18/18 首跑即绿 ×2；十层链 t1–t10 全绿（全量后端 330 OK / 1 skip / 74.8s）。诚实记录：首链因自审发现 descriptor axisKind=unknown 时仅凭长度匹配放行联动的守卫漏洞被主动废弃（与 #20「明示 residue 轴才可信」先例不一致），杀链修守卫（unknown 仅 inline 放行）后重跑全绿；链内 SEC-GREP 仍为 BSD grep -P 假阴性，手动 diff-scoped 复扫 CLEAN。

## 2026-10-25 持续迭代：按 PAE 着色的界面接触线

#22 收尾后把界面分析从「残基高亮」升级到「度量可视化」。依据四源：ChimeraX alphafold contacts 官方文档（rbvi.ucsf.edu，跨链 <8 Å 残基对之间画线、按该对 PAE 着色、0/5/10/15/20 Å 图例，distance 8 默认、无 PAE 过滤）；CASP RR 官方格式（predictioncenter.org，接触判定 Cβ–Cβ<8 Å 祖定义）；LIVIA（flyark.github.io，cLIR=PAE≤12 & Cβ≤8 双条件体系与线性/环形接触图）；AF3 contact_probs 工具生态（MaybeBio/alphafold-analyser，8 Å 代表原子口径两独立实现）。设计决策：距离用 Cα≤8 Å（解析器单 CA 存储，Cβ 不可得不猜）；距离不过滤 PAE（ChimeraX 语义——颜色传达置信，高 PAE 近距对恰是「接触但朝向可疑」的关注点）；PAE 缺失/非有限的对不上色、不导出（不猜）；2048 对上限诚实截断附警告；仅主模型 + 非 Surface。

1. [完成] 内核 parsers.interface_contacts 增 lines=True 参数：同一 15 Å 网格扫描内顺带收集 ≤8 Å 跨链对（close_pairs ⊆ partner 对），PAE 取两方向 min、round 2，sorted 后导出 {i,j,pae}（上限 CONTACT_MAX_LINES=2048 + linesTruncated）；默认调用返回形状不变（旧契约零破坏）。顺带根治 #20 潜在 bug：directed 构建跳过 None/非有限单元格（JSON null PAE + 邻居对原会 min(None,…) TypeError）。
2. [完成] 接线：attach_interface_contacts 与 server 导入路径以 lines=True 调用并落 result['interfaceLines']（非空才落）+ 截断警告；store.list() 剥离 $.result.interfaceLines。
3. [完成] 前端 web/app.js：#contactlines-toggle（title 注明 ChimeraX 口径、五档着色、上限、主模型限定）；applyViewerStyle 顶部 removeAllShapes()（圆柱为命令式 shape，每次重建保持一致）+ 画线块（CA 索引 Map、整数 residueNumber、五档 #2b6cb0/#4fa8d8/#a8c95a/#e0c341/#e89a3c 蓝→黄、radius .1 圆柱、contactLineCount 探针）；surface 拦截 toast。
4. [完成] 测试：test_result_artifacts 新增 lines 契约（7.5 Å 双线含 12 Å PAE 对照画=无 PAE 过滤文档化、9.5 Å 有接触无线=8-vs-15 区分、双 null 跳过、7 Å×600 密堆 2048 截断、默认调用无 lines 键）；attach 正例（x=7 有线）+ 负例断言扩展；test_api 导入二聚体断言 interfaceLines 缺席（几何 9/10 Å>8）+ store 剥落数组；browser_ranked_models 接触线切换断言（显示=2 线、关=0，18→19 项）+ job-m 缺席断言；README 功能句 + 计数同步。

验证计划：同 #22 十层链。
验证结果：首链 t9 红——browser_confidence_color_ux 的 vm stub viewer 缺 removeAllShapes（测试基建落后于 #23 新 API 调用，非产品 bug），补 stub 一行 no-op 后按纪律杀链全量重跑；重跑 t1–t10 全绿（全量后端 331 OK / 1 skip / 71.1s；browser_ranked_models 19 项首跑即绿；workspace-ux 5 套件绿）；手动 diff-scoped SEC-GREP CLEAN。另如实记录：新内核测试 2 处预期错（6.5 Å 邻居也成线、9.5 Å 处 PAE=12 对不计接触）由红跑纠正，内核行为始终正确。

## 2026-10-25 持续迭代：PAE 拖框矩形选区

#23 后继续补齐 PAE 图交互。依据六源：PAE Viewer NAR 全文（PMC10320053——拖框选取打分残基 x 段青色、对齐残基 y 段橙色、两段重叠区域洋红，选中区下方数值化汇报）；ChimeraX Recipes Mean PAE 页（拖框读「Mean PAE 5.97 in dragged box /A:139-176 aligned to /A:2-19」句式）；ProteinIQ（PAE 矩阵框选均值读数）；Lahuta 博客（ChimeraX 拖框选区操作实践）；Jalview（框选联动惯例）；AFDB 批评源（同一结构两区间同色不可区分——三色方案的动机）。设计决策：拖框 >4px 才成框、纯点击保持 #16 窗口契约；均值只统计非空格（null 不计入，不猜）；采样视图读数标注（采样格）且不联动 3D（axisKind==='residue' 或 inline 对齐才联动，与 #20/#22 同标准）；Escape 与清除按钮双退出；仅主模型 + 非 Surface。

1. [完成] web/pae-viewer.js：模板加 #pae-selection 覆盖层 + #pae-selection-note；mount 拖拽机件（cell() 像素→格坐标、hideDragOverlay/paintDrag 百分比定位、clearSelection、finalizeSelection 原始索引区间 d.rowIndices[y] 映射 + 非空格均值 (sum/count).toFixed(2) + 清除选区按钮 + 对齐时 window.setPAESelection({rows,cols})）；mouseup 二分（wasDrag→finalize；否则原 click 行为窗口加载）；mousemove 拖拽中跳过 hover；stop() 清联动与选区；document Escape 键清选区。
2. [完成] web/app.js：模块级 paeSelection + window.setPAESelection（key 去重；序列条 pae-sel-row/pae-sel-col/pae-sel-overlap 三类管理，先算行内交叉再分类）；applyViewerStyle 选区块（主模型 + 非 surface 守卫；仅行残基橙 #f0863c、仅列残基青 #22c4cf、重叠洋红 #c94fc0 球体 r=1.2）；styles.css 覆盖层 + note + 三类描边。顺带修正 #22 颜色反转：悬停行改橙、列改青（PAE Viewer 原文：x=打分=青、y=对齐=橙）。
3. [完成] 测试 browser_pae_lazy（18→19 项）：悬停 3D 断言双色对调 + 检查语更正；新增拖框测试（3×3 fixture pae 1-9；mouse.down 于 (2.5/3, 0.5/3) → move 至 (1.5/3) steps=4 → up；note 正则 选区 行 1–2（对齐） × 列 3–3（打分） · 2 格 平均 PAE 4.50 Å；序列条三类计数；3D resi1,2 橙 + resi3 青；Escape + 移出后 note 隐藏、类清零、球体清空）。README 悬停句色向更正 + 拖框功能句。

验证计划：同 #23 十层链。
验证结果：pae_lazy 19/19 首跑即绿；十层链 t1–t10 全绿（全量后端 331 OK / 1 skip / 72.4s）；手动 diff-scoped SEC-GREP CLEAN。诚实记录：本轮零红跑；主要价值点是自审发现并修正 #22 的双色映射反转（所引论文原文 x=打分段=青、y=对齐段=橙，实现曾相反），修正覆盖 app.js/pae_lazy 断言/README 三处。

## 2026-10-25 持续迭代：AFM-LIS 本地界面度量

#24 后把界面置信度从「全局对分」推进到「局部残基对置信」。依据六源：LIVIA About（iLIS=√(LIS×cLIS)、conf=1−PAE/12、双向平均、LIA 双向计数、iLIS≥0.223=10% FPR Y2H 基准）；flyark/AFM-LIS 源码（transform_pae_matrix/calculate_mean_lis 正格均值、空方向计 0）；Kim & Perrimon 2026 bioRxiv（几何平均消除「高置信远距」假阳性类）；af-analysis readthedocs 独立实现（LIS_matrix pae_cutoff=12）；Kim 2024 PMC12191236（PAE=12 为 ROC 最大 AUC cutoff）；LIVIA Prediction Analysis（FPR 分带 ≥0.551/0.339/0.223）。设计决策：LIS 家族并入 interface_contacts 单遍历内核（8Å close_pairs 已有，两调用点自动获益）；距离 Cα≤8Å 代原文 Cβ≤8Å（单 CA 存储，README/tooltip 如实标注）；conf=0 格（PAE=12）不计入均值（AFM-LIS block>0 语义）；无合格格的链对不列（不产 0 噪声）；actifpTM 候选明确排除（正牌需 distogram，AF3 无；LIVIA 仅 PAE 近似且自标偏高——不实现近似口径的论文度量）。

1. [完成] 内核 parsers.interface_contacts：行遍历内逐跨链格累积 conf（方向分桶 sum/count + 接触格 close_pairs 双向成员判断），scores 输出 {a,b,lis,clis,ilis,lia,clia,ilia,ilisa}（lis/clis/ilis round4、ilia round1、ilisa round2）；attach_interface_contacts 与 server 导入路径落 result['interfaceScores']（非空才落）；store.list() 剥离 $.result.interfaceScores。
2. [完成] 前端 web/app.js：iscores 过滤 + ilisOf/ilisBand（0.551/0.339/0.223 FPR 带）；chips 追加 iLIS span（复用 ipsae-band 四档配色语言）+ tooltip 增 iLIS 全口径说明。
3. [完成] 测试：test_result_artifacts 新增 test_interface_scores_follow_afm_lis_convention（5×5 手算 fixture：LIS 0.6806/cLIS 0.75/iLIS 0.7144/LIA 6/cLIA 2/iLIA 3.5/iLISA 2.47；远距 case iLIS 归零；全 30 Å 无格不列；None 跳过 lia=3）+ attach 正例（0.75 全等 case）+ 负例断言 interfaceScores 缺席 + #20 旧精确形状断言随增量 scores 键更新；test_api dimer（LIS 0.7917/8 格、9/10Å>8 → iLIS 诚实归 0）+ StorageTests 剥离数组；browser_ranked_models fixture interfaceScores + chip iLIS 0.81/high 断言（19→20 项）；README 功能句 + iLIS chips 计数同步。

验证计划：同 #24 十层链。
验证结果：内核冒烟对拍手算时自捕反向接触格漏查 bug（close_pairs 有序对成员判断需双向查）并修复；修复后手算全对齐。后端 40/40；browser_ranked_models 20/20 首跑即绿；十层链 t1–t10 全绿（全量后端 332 OK/1 skip/70.8s）；手动 diff-scoped SEC-GREP CLEAN。

## 2026-10-25 持续迭代：3D 界面着色模式

#25 后把界面分析从「数据清单」落到「视觉焦点」。依据四源：LIVIA About（Gray non-LIR 选项、Mol* 默认 LIR cartoon 视图、Gradient 预设 LIR 浅/cLIR 深链色）；LIVIA Prediction Analysis（Show complete structure / Gray non-LIR 两级显示控制）；ChimeraX interfaces 官方文档（Show Contact Residues：目标链界面残基着色 + 伙伴链其余部分浅灰剪影、隐藏链节点灰显）；flyark/LIVIA GitHub README 与 PyMOL InterfaceResidues 实践（非界面残基灰化、界面高亮为通行惯例）。设计决策：以着色模式（color-select 选项）而非开关实现——与 confidence/chain/spectrum 同级、模式间互斥清晰；仅 ifaceData（主模型 + 有界面接触数据）提供选项，其余场景 select 回退显示按链着色且 applyViewerStyle 走链配色（与 bFactorConfidenceColorer()||chainColoring 同式文档化回退）；非界面灰 #8e9ca6 复用图例「未匹配」灰语义；Cartoon/Stick 用字面色（3Dmol 顶点级可观测），Surface 走渲染期 colorfunc（与现有 surface 无字面色断言一致）。

1. [完成] web/app.js applyViewerStyle：interface 分支（groups=interfaceContactSelection()；非 surface → coloring={color:'#8e9ca6'} 字面灰底 + 样式应用后逐接触组 addStyle per-链字面色 {cartoon|stick+sphere}；surface → byChain Map colorfunc 链色/灰）；渲染后端已算区间、前端不推距离（沿 #21 契约）。
2. [完成] web/app.js renderStudio：#color-mode 追加 interface 选项（title 注明 LIVIA Gray non-LIR 惯例与回退语义）；chain 选项 selected 条件含 (state.color==='interface'&&!ifaceData) 回退显示。
3. [完成] 测试 browser_ranked_models（20→21 项）：job-m 断言选项缺席；job-r selectOption('interface') 后 waitForFunction 断言 resi≥5 原子 cartoon.color==='#9edac6'（链色）且 resi<5 ==='#8e9ca6'（灰）；切回 chain 断言字面色全清（无残留）；README 功能句 + 21 项计数。

验证计划：同 #25 十层链。
验证结果：诚实记录两处测试侧修正——(a) 首版断言经 colorfunc 写法 8s 超时，探针（临时副本文件，不动真测试）证实 3Dmol 把 colorfunc 解析进 WebGL colorArray 而不落 atom.style，字面色才可端到端断言，产品随即改为字面色方案（行为不变、可观测性恢复）；(b) 第二断言初写期待链模式字面色（不存在），修正为「字面色清除」并经探针证实无残留。终态 browser_ranked_models 21/21 绿；十层链 t1–t10 全绿（全量后端 332 OK/1 skip/72.7s）；手动 diff-scoped SEC-GREP CLEAN。

## 2026-10-25 持续迭代：链间 2D 接触图

#26 后把界面分析补上「序列邻接」维度——PAE 热图是全局×全局，3D 接触线是空间视角，均不直读「哪段序列面对哪段」。依据三源：COcaDA 蛋白接触数据库文档（接触图两轴各代表一条链、每点一对残基、悬停显全对接触明细、链对可选——跨链接触图即其标准形态）；ConPlot（Bioinformatics 2021, PMC8428603——接触图/distogram 为残基对可视化标准形式，可叠加 1D track）；LIVIA universal 页 + PMC13174586（linear contact map 连接 3D 结构中物理接触的 cLIR 残基对——同一组接触对的序列邻接呈现，另有 chord 全模型总览）。设计决策：复用 #23 interfaceLines 制品（Cα≤8Å、较低方向 PAE、上限 2048），零后端改动；每对链一个小 SVG（多链时并排小倍图）；每点=一接触对、悬停 title=残基身份（链:残基号+氨基酸）+Cα≤8Å+PAE；点色沿用 3D 接触线五档分带（#2b6cb0/#4fa8d8/#a8c95a/#e0c341/#e89a3c = ≤5/–10/–15/–20/>20 Å）两视图同读；轴按链内序列位置、端点刻度为结构残基号、Chain 标签用链配色；PAE 缺失对不画点（与 3D 同诚实规则）；残基数组缺席或索引越界则整组跳过不猜。

1. [完成] web/app.js renderChainConfidence：contactList 后新增 lineColor/lines/resAll/mapGroups 分组（跨链守卫 first.chain!==second.chain）+ contactMaps 模板（160×150 viewBox、白底、xy 轴线、链色 Chain 标签、端点残基号刻度、circle+title）+ contactLegend 五档图例；返回模板插 ${contactList} 与 note 之间。
2. [完成] web/styles.css：.contact-map 卡片（inline-flex 纵排、复用 pae-contact-row 底色语言）+ svg 尺寸 + .contact-map-legend 图例条。
3. [完成] 测试 browser_ranked_models（21→22 项）：job-r 断言 [data-pair="A-B"] 图存在、circle 数=2、两个 title 正则（A:5/B:1 PAE 13、A:6/B:1 PAE 6.5）、fill 集合 {#4fa8d8,#a8c95a}、图例存在；README 功能句 + model-ui 22 项计数同步。

验证计划：同 #26 十层链。
验证结果：诚实记录——首跑红在测试侧：fixture 原两条 interfaceLines（{i:4,j:5},{i:3,j:5}）按 residues 数组落在链 A 内部（0–5 皆 A），被产品侧跨链守卫正确跳过；真实后端 interface_lines 只产跨链对（partners 扫描即跨链），系 fixture 不严谨而非产品 bug。修 fixture 补两条真跨链 line（{i:5,j:6} A6↔B1、{i:4,j:6} A5↔B1），pdbPrimary 无 B 链原子 → 3D 侧自动跳过、#23 contactLineCount===2 断言不受影响（顺带验证了 3D 缺原子跳过与 2D 跨链守卫两侧行为）。复跑 browser_ranked_models 22/22 绿；十层链 t1–t10 全绿（全量后端 332 OK/1 skip/72.8s）；手动 diff-scoped SEC-GREP CLEAN。

## 2026-10-25 持续迭代：环形接触总览

#27 后补全接触图家族：逐对 2D 图在 >2 链时需逐方格看，缺一张全链对总览。依据三源：LIVIA universal + About（Circular Contact Map = chord diagram：弧=链、弧长∝链长、cLIR 接触线跨全部链对、可选 pLDDT/domain 环、Circos 式刻度）；AlphaBridge（PDB-REDO，GitHub ribbon_plot：circular layout showing all assigned interfaces and contact links——独立工具同惯例）；COcaDA/ConPlot（#27 已引，接触图家族坐标参照）。设计决策：复用 #27 分组（mapGroups，跨链守卫已滤同链对）与五档 PAE 色带、悬停 title 与 2D 点完全一致（两图一数据一语言）；弧角∝链残基数、链间留 0.06 rad 间隙、链色带 stroke 8（R=66）、弦为过圆心二次贝塞尔（inner=62 接弧带内缘）；链标签置于弧中点外侧（R+11）；链集合取 job.chains 与 residues 交集（只画有残基的链）；mapGroups 空则整卡不渲染（与 2D 图同门控）。

1. [完成] web/app.js renderChainConfidence：contactLegend 前新增 contactChord IIFE（present/members/count 累积角度、point/bandPath 几何辅助、chords 从 mapGroups.values() 展平映射、band/labels、170×170 viewBox SVG 卡片）；返回模板 contact-maps 容器内追加 ${contactChord}。
2. [完成] web/styles.css：.contact-chord svg 尺寸 170×170。
3. [完成] 测试 browser_ranked_models（22→23 项）：chord 卡存在、chord-band 2（链 A/B）、chord-line 2、title 正则（A:5↔B:1 PAE 13 / A:6↔B:1 PAE 6.5）、stroke 集合 {#4fa8d8,#a8c95a}；README 功能句 + model-ui 23 项计数。

验证计划：同 #27 十层链。
验证结果：browser_ranked_models 23/23 首跑即绿（零调试弧线）；十层链 t1–t10 全绿（全量后端 332 OK/1 skip/74.2s，零后端改动）；手动 diff-scoped SEC-GREP CLEAN。

## 2026-10-25 持续迭代：序列条界面接触残基标记

#28 后把界面接触从「图/3D」落到「序列本体」——LIVIA 系列可视化里序列条是残基级信息的第一入口，界面残基必须在序列上直接可见。依据三源：LIVIA sequence viewer（LIR/cLIR 高亮惯例：界面残基在序列本体标记，viewer 直读接触集）；ProSAT+（H-ITS，序列特征映射结构高亮的同型工具）；RCSB Sequence Annotations Viewer + Jalview（序列级特征轨道为通行惯例）。设计决策：单一诚实层——只标后端高置信接触集（PAE<10 & Cα<15 的 interfaceContacts，与 #21/#26 着色同集），不造假 LIR 层（无全接触集制品）；标记 = 链色下划线（border-bottom 链配色，与 2D 图/chord Chain 标签同调色板）+ 悬停 title 后缀「界面接触残基」；仅主模型（与 #21/#26 共用 interfaceContactSelection 守卫，采样切换自动消失）；residueNumber 非整或链不匹配则跳过不猜。

1. [完成] web/app.js renderSequence：chainIds 后建 ifaceMarks（interfaceContactSelection() 返回 [{chain,resi}] → Map<chain,Set>），span 模板逐残基判 marked（链 trim 归一、residueNumber 整数校验）、style 追加 border-bottom-color、class 追加 iface-contact、title 追加标注。
2. [完成] web/styles.css：.residue.iface-contact（border-bottom:2px solid + padding-bottom:1px）。
3. [完成] 测试 browser_ranked_models（23→24 项）：job-r 断言标记数=6（interfaceContacts 区间并集 A5,A6,B1–4）、data-residue 序列 ['4'..'9']、下划线色按链分（#9edac6/#b7cb85）、首标记 title 含「界面接触残基」；job-m 无界面数据断言零标记；README 功能句 + model-ui 24 项计数。

验证计划：同 #28 十层链。
验证结果：诚实记录一处产品侧首红——t5 超时：新代码把 interfaceContactSelection() 返回值当 Map 用（ifaceGroups.get(chain)），实际返回数组 [{chain,resi}] → TypeError 打断整个渲染管线；修正为先包装 ifaceMarks=new Map(groups.map(g=>[g.chain,new Set(g.resi)]))。修正后 browser_ranked_models 24/24 绿；十层链 t1–t10 全绿（全量后端 332 OK/1 skip/73.8s，零后端改动）；手动 diff-scoped SEC-GREP CLEAN。

## 2026-10-25 持续迭代：逐链对 pDockQ/pDockQ2 界面置信度

#29 后界面分析有了 LIS/ipSAE 两族得分，缺业界最通用的 DockQ 代理族——pDockQ 系是 AlphaFold-Multimer 界面质量的既成标准。依据五源：Bryant et al. 2022 Nat Comms（pDockQ 原文：x=界面残基⟨pLDDT⟩×log₁₀(接触数) 过 sigmoid L=0.724 x₀=152.611 k=0.052 b=0.018，界面残基=参与 ≥1 跨链 Cβ≤8Å 接触的两链残基并集去重）；Zhu et al. 2023 Bioinformatics btad424/PMC10348836（pDockQ2 原文：逐链方向 X=⟨1/(1+(PAE/10)²)⟩×接触加权⟨pLDDT⟩ 过 sigmoid L=1.31 x₀=84.733 k=0.075 b=0.005，DockQ 分级 ≥0.23/0.49/0.80；并明确指出 pDockQ 在 AFM 多聚体上偏高）；其参考实现 pdockq2.py 本身用 Cα 接触（foldmetrics 变体表佐证 Cα-for-Cβ 为文档化变体而非猜测）；ProteinIQ DockQ 指南（≥0.23 可接受 / ≥0.5 confident 阈值）；LIVIA pDockQ 家族表（工具族全景）。设计决策：接触集与 #23/#27 共用 Cα≤8Å close_pairs（零新几何）；scores 行仍按 LIS 家族键列出（有合格 PAE<12 格的链对）——纯物理接触但无 PAE 支持的链对不因 pDockQ 进表（那恰是 Zhu 指出的 pDockQ 假阳性类，不放大它）；pDockQ 需全部界面残基有 plddt（all-or-nothing，不猜均值）；pDockQ2 逐接触格跳过 PAE 缺失格、聚合取两方向最大（论文未定义聚合，foldmetrics 惯例）；不可算则键缺席。前端 chips 复用 ipsae-band 类分带（pDockQ ≥0.5/0.23；pDockQ2 DockQ 分级 ≥0.8/0.49/0.23），tooltip 全文标注公式出处 + Cα 代 Cβ 变体声明 + AFM 偏高警示（分带参考非 DockQ 标定）。

1. [完成] backend/parsers.py：PDOCKQ_*/PDOCKQ2_* 常量块；lis 行循环后 close_pairs 单遍累积 pdockq_stats（n 接触数、interface 残基索引并集、逐方向 side_plddt/side_n/side_t，接触格 plddt+PAE 双有限才计入）；score_rows 追加 pdockq（round 3，⟨pLDDT⟩_int×log₁₀n 过 sigmoid）与 pdockq2（逐方向乘积过 sigmoid 取 max），不可算缺席；docstring 全文声明公式、变体、诚实规则。
2. [完成] web/app.js：pdockqBand/pdockq2Band 分带函数；chips 块整体重写为 tip[]/spans[] parts-array join 结构（原嵌套模板在我首轮编辑中被改坏——19 反引号嵌套地狱不可维护，结构性重写根治）；tip 追加 pDockQ/pdockq2 释义段，spans 追加两个条件 chip。
3. [完成] 测试：test_result_artifacts 新增 test_interface_scores_carry_pdockq_family（6 残基 fixture 手算 pdockq=0.019/pdockq2=0.395；无 plddt 双键缺席；接触格 PAE 缺失 pdockq2 缺席 pdockq 保留 0.018）；test_api 二聚体 fixture 最近跨链对 9Å>8 → close_pairs 空 → 键缺席，legacy 精确断言零改动验证；browser job-r interfaceScores 加 pdockq:0.52/pdockq2:0.61，断言 chip 文本 + high=3/mid=1（0.61 按 DockQ 分级是 mid）；checks 25 项。
4. [完成] README.md：chips 描述句 + 公式/变体/警示说明 + model-ui 25 项计数。

验证计划：同 #29 十层链（/tmp/verify30.sh）。

## 2026-10-25 持续迭代：界面聚焦相机 + 委托监听器幂等修复

#30 后界面分析维度齐全（表/chips/2D/chord/序列/3D），缺「从分析跳到 3D 位置」的动线。依据三源：3Dmol.js 官方文档（GLViewer.zoomTo(sel,animationDuration)——zoom to center of atom selection、slab 随选择、空选择=全场景；AtomSelectionSpec 官方 predicate 字段「user supplied function passed AtomSpec → boolean」；specs.ts resi 区间/列表语法）；ChimeraX view/Focus 官方文档（focus=平移+缩放+裁剪面包裹选中项包围盒；官方邮件列表确认菜单从 View 改名 Focus 的语义理由）；Mol* Maneuvering 官方文档（focus 调整相机与旋转中心到选中原子/残基，选中即聚焦惯例）。设计决策：接触行每链对一「聚焦界面」按钮；选择=interfacePairSelection（interfaceContacts 该链对 resA/resB 区间→{chain,resi[]}，与高亮同集）；predicate 复合选择两链界面残基；zoomTo(sel) 即时聚焦（Mol* 聚焦本即瞬时，不用动画）；同键再点=toggle-off 回全貌（zoomTo()+zoom(1.07) 与初始一致）；selectedAtoms 预检为空不聚焦（绝不 zoomTo 空选择——官方文档：空选择无 slab）；仅主模型（viewerModelInfo().index 守卫与 #21/#29 同源）。

1. [完成] web/app.js：interfacePairSelection(a,b)（区间展开同 interfaceContactSelection、单链对过滤）+ focusInterfacePair(a,b,btn)（toggle 状态 state.ifaceFocus、predicate 选择、active 类、zoomTo）；contactList 每行追加按钮；bindViewEvents 区块新增委托监听器。
2. [完成] web/styles.css：.iface-focus-btn（与图/表同视觉语言）+ .active 态。
3. [完成] 测试 browser_ranked_models（25→26 项）：按钮存在+title 惯例注；click→state.ifaceFocus==='A|B' + active 类；再点→null + active 清除（force:true——Playwright actionability 重试会双派发该 toggle，注释说明）；job-m 无接触数据零按钮；README 功能句 + model-ui 26 项计数。

验证计划：同 #30 十层链（/tmp/verify31.sh）。

## 2026-11-08 持续迭代：接触图 pLDDT 置信度轨道（#32）

#31 收官部署后循环重启，直接落地上轮已四源核证的 #32 候选：2D 接触图读「哪段面对哪段」却不读「这段可不可信」。依据四源：ConPlot（Bioinformatics 2021, PMC8428603，接触图主视图周边多 track 行的标准版式）、SeqVisToolkit（1D 置信度 track 叠加到 2D 图的惯例）、LIVIA（接触视图旁渲染 pLDDT track）、easyFold（1D 置信度与 2D 图 linked views）。设计决策：轨道值=主结果逐残基 plddt（getPlddt 与 3D 着色同源），按 getPlddt 数组长度==residues 数量对齐（长度不符不画——不猜对齐）；连续同带残基 run-length 合并（长链不爆 DOM rect 数）；AF DB 四带色与 3D 视图/置信度曲线同一 confidenceColor；某侧全部无有限值则该侧不画、图例 pLDDT 段按需出现（诚实规则：缺失残基段留空，不造灰色假带）；仅随 2D 图出现（chord 总览不加轨道——弧上轨道是另一惯例，不混搭）。零后端改动。

1. [完成] web/app.js：tracksOk 门控 + trackRuns RLE + resIndex（residues 对象→全局索引 Map）；contactMaps 版式重构（viewBox 164×158、plot 38/14 起、轨道 top y5/left x29、标签/刻度全部重排）；卡片 title 与图例按轨道出现与否追加说明。
2. [完成] web/styles.css：.contact-map svg 尺寸 164×158；.contact-chord svg 改 158×158 方形（顺带消除既有 170:170 viewBox 被 160×150 拉伸的 6% 纵向压扁）。
3. [完成] 测试 browser_ranked_models（26→28 项）：新增 job-t 双链 fixture（A plddt [95,72,73,30,88,41] 含 72/73 相邻同带对、B [15,78,52]）；断言 top 5 rect（合并宽 41.3）/left 3 rect、四带色序、dot 四档色、图例含 pLDDT、任务列表排序含 job-t；job-r 无 plddt 负例（零轨道 + 图例无 pLDDT）。README 功能句 + model-ui 28 项计数。

验证计划：browser_ranked_models 28/28（TDD 红在轨道断言、绿全过）+ node --check + 全量后端 unittest（零后端改动回归确认）。

## 2026-11-08 持续迭代：PAE 热图 LIS/cLIS 逐格置信视图（#33）

#32 接触图两轴有了 pLDDT 轨道，但 PAE 热图本身仍只读绝对 Å 值——LIS 家族的「逐格 conf」语义（哪些格可信、哪些格被口径排除）在热图本体不可见，chips 里的 LIS 值无法与矩阵逐格对照。依据：AFM-LIS 原文 Kim & Perrimon 2026（conf=1−PAE/12 逐格定义、仅 PAE<12 Å 格计入 LIS、cLIS 限 Cβ≤8 Å 接触格；本工具单 Cα 存储，沿用 #30 起的 Cα-for-Cβ 口径并在 UI 如实标注）；LIVIA（cLIR 接触过滤与 LIS 逐格展示口径）；仓库既有实现（#28 起 LIS/cLIS/iLIS chips 的同一公式族——本视图是它的逐格可视化，口径必须逐字一致否则两处数字对不上）。设计决策：纯前端展示变换（PAE 数据已加载、interfaceLines 已随结果返回，零新请求零后端改动）；色带沿用 PAE 原 ramp 但 t=v/12（绿=conf 1.0 与 PAE 视图绿=低 Å 同向，学习成本零）；PAE>12 Å 的格灰显（与数据缺失同灰但 tooltip/图例注明排除语义，不造第二灰阶）；cLIS 模式严格门控——session.contacts 为空或 residueIdentity 未证对齐（token 轴）时按钮 hidden（诚实规则：没有接触证据就不提供接触过滤视图）；色标/悬停/选区读数全部随模式切换（conf 1.0/0.0 ↔ 0 Å/N Å；悬停给 conf 两位小数或排除原因；选区报「平均 conf（计入 n/N 格）」与 chips 的计入口径同语义）；mode 存 session、paint 全量重算（预览/窗口/精确三层共用一条路径）。

1. [完成] web/pae-viewer.js 模板：pae-mode-switch 分段控件（PAE Å / LIS conf / cLIS 接触；cLIS 默认 hidden、按钮 title 注 Kim & Perrimon 2026 口径与 Cα 标注）；色标 min span 赋 id（pae-color-min）供模式切换。
2. [完成] web/pae-viewer.js mount：session.mode='pae'；interfaceLines 过滤整数 i/j 建 i|j 双向 contacts Set；clisOk=有 contacts 且 residueIdentity 证对齐，据此显隐 cLIS 按钮；模式点击监听（active/aria-pressed 同步 + session.data 存在时 repaint）。
3. [完成] web/pae-viewer.js paint：像素循环按模式分支（PAE: t=v/max；LIS/cLIS: t=v/12 且 v≤12、cLIS 再查 contacts Set，不满足即灰 [196,201,198]）；色标/灰色图例/method-note/模式标签随模式切换；maxPae 颜色缓存仅 PAE 模式更新（conf 尺度固定 12 不需要）。
4. [完成] web/pae-viewer.js 悬停与选区：mousemove 值文本按模式输出（conf x.xx（PAE v Å[ · Cα≤8 Å 接触]）/ >12 Å 不计入 LIS / 非接触格未计入 cLIS / 数据缺失）；finalizeSelection 累计 confSum/confCount/contactCount，LIS 报「平均 conf x.xx（计入 n/N 格）」、cLIS 报「接触格 n · 平均 conf x.xx」。
5. [完成] web/pae-viewer.css：.pae-mode-switch（flex-shrink:0）+ 按钮字号 8px/padding 3px 8px（与面板 8-9px 视觉语言一致）。
6. [完成] 测试 browser_pae_lazy（19→21 项）：2×2 fixture（pae [[2,16],[6,10]]、residues 两链、interfaceLines [{i:0,j:1}]）像素级断言 LIS 重着色（63,109,87 / 132,162,131 / 灰 196,201,198）、图例 conf 1.0/0.0、method-note 公式句、悬停 conf 0.83 与排除文案、对角拖框「平均 conf 0.50（计入 3/4 格）」、cLIS 四角三灰一绿、cLIS 悬停接触/非接触两种、负例 remount 无 interfaceLines 时 cLIS 隐藏 LIS 可用。README 功能句。

验证计划：browser_pae_lazy 21/21（TDD 红→绿）+ npm run check + 全量后端 unittest（零后端改动回归确认）+ SEC-GREP diff-scoped。

验证结果：红如预期（[data-pae-mode] 超时）；绿 21/21 首跑通过；node --check 全过；后端 333 OK/1 skip（82.5s）；SEC-GREP CLEAN（3 文件 +75/−10，无凭据模式）。

## 2026-11-08 持续迭代：逐链 LIR/cLIR 残基集（#34）

#33 后 LIS/cLIS 有了逐格热图，但「哪些残基构成这个界面」只有 PAE<10&Cα<15 的高置信接触集（interfaceContacts），缺 LIVIA 的残基级口径全集——LIR（对侧链存在 PAE≤12 Å 格）与 cLIR（其中再限接触）恰是 AFM-LIS 家族「残基级证据」的正式定义，也是诱变设计（mutagenesis）的直接输入。依据三源：LIVIA 官方文档（LIR/cLIR 定义原文、CSV 的 LIR_i/j 计数 + LIR_indices_i/j 紧缩区间列、Fill gaps ≤10/Min segment ≥3 为展示层参数不进口径）；AFM-LIS GitHub 仓库（同一口径、Cβ≤8 Å 接触距）；DeepWiki AFM-LIS（公式与实现行号）。设计决策：与 LIS 同一遍矩阵扫描累积（每个 PAE<12 格两侧残基同时入 LIR；同格再判 close_pairs 入 cLIR——与 cLIS 的接触格判定完全同源，零新几何）；输出双链计数 + 紧缩区间（0 起结构索引与 interfaceContacts resA/resB 同基，前端 +1 显示沿用 fmtRanges）；Cα 代 Cβ 变体沿用 #28 起声明口径；区间超 CONTACT_MAX_RANGES=512 截断加 lirTruncated（诚实截断先例）；LIVIA 的 gap-fill/min-segment 是展示层参数，不进口径（未来 3D LIR 卡通着色迭代再引入）；残基级假阳性形态可读——「PAE 可信但物理远距」残基停在 LIR、进不了 cLIR，与 iLIS 几何平均的过滤同构。

1. [完成] backend/parsers.py：lis entry 增 lir/clir 双侧 set；LIS 循环逐格入集（行/列各归其链侧）；score row 追加 lir/clir 计数 + lirRanges/clirRanges 区间 + 超限 lirTruncated。
2. [完成] web/app.js：fmtRanges 上移至 chips 前（原在 contactList 前定义、chips 用不到的 TDZ 顺序问题顺手根治）；chips tooltip 追加 LIR/cLIR 全口径段（含 Cα 变体声明与逐链 1 起区间）；chip 行追加「LIR a+b · cLIR c+d」计数文本。
3. [完成] 测试：后端新测（手算 6 残基 fixture：LIR A=[0,3]/B=[4,5]、cLIR A=[0,1]/B=[4]，远距变体 clir=[0,0]）；既有 4 处精确断言补新键；browser job-r interfaceScores 加 lir/clir/区间 → chips 文本 + tooltip 区间断言（checks 28→29）。README 功能句 + model-ui 29 项计数。

验证计划：后端新测红→绿 + test_result_artifacts/test_api 全绿 + browser_ranked_models 29/29 + node --check + 全量后端 unittest + SEC-GREP diff-scoped。

验证结果：后端红 KeyError 'lir' → 绿（42/42 两模块）；browser 红 /LIR 4\+2/ → 绿 29/29；npm run check exit 0；全量后端套件运行中（结果见 progress.md）；SEC-GREP CLEAN（唯一命中为「token-kind axis」领域注释）。

## 2026-11-08 持续迭代：LIpLDDT/cLIpLDDT 逐链界面 pLDDT（#35）

#34 有了残基集（哪些残基构成界面），缺「这些残基本身可不可信」的度量——LIVIA 的 LIpLDDT/cLIpLDDT 正是 LIR/cLIR 残基的逐链平均 pLDDT（CSV 标准列），与 iLIS（位置可信度）正交：LIpLDDT 高=界面残基本身模型得好。依据：LIVIA 官方文档指标表 + AFM-LIS GitHub CSV 列定义（#34 研究三源已覆盖，无新研究）。设计决策：逐集 all-or-nothing（该集任一残基缺有限 pLDDT → 该集键缺席，不猜部分均值——pDockQ 先例）；两集独立裁决（LIR 缺 pLDDT 不连坐 cLIR，cLIR ⊂ LIR 但均值域不同）；cLIR 空（无接触）→ clipLddt 自然缺席（空集无均值）；chips 纯文本不带 band 类（单 band 类无法诚实表达双链两值，AF DB 四带解读放 tooltip）。

1. [完成] backend/parsers.py：lirRanges 块后追加 lipLddt/clipLddt 计算（集并集校验 all finite → 逐侧 round(sum/len,1)）。
2. [完成] web/app.js：chips tooltip 追加 LIpLDDT 段（LIVIA CSV 口径 + AF DB 四带解读 + 不猜均值声明）；chip 行追加两个条件 span。
3. [完成] 测试：后端扩展 #34 测试（含逐集独立负例：A2 ∈ LIR ∉ cLIR 去 pLDDT → lipLddt 缺席 clipLddt 存活；再去 A0 pLDDT → 双缺席）；browser job-r 加 lipLddt/clipLddt → chips 文本 + tooltip 断言（checks 29→30）。README 功能句 + model-ui 30 项计数。

验证计划：后端红→绿 + 两模块全绿 + browser 30/30 + node --check + 全量后端 unittest + SEC-GREP。

验证结果：后端红 KeyError 'lipLddt' → 绿（修正一处我方测试预期错误：逐集 vs 并集 gating）；browser 红 /LIpLDDT/ → 绿 30/30；npm run check exit 0；SEC-GREP CLEAN。

## 2026-11-09 持续迭代：3D LIR/cLIR 双色着色（#36）

#34/#35 把 LIR/cLIR 落到 chips 与数值，3D 视图只有「界面着色」（高置信接触集灰化其余）——缺 LIVIA 的 signature 视图：LIR 浅色卡通 + cLIR 深色残基，一眼读出「可信界面在哪、其中真正接触在哪」。依据（#34 三源覆盖）：LIVIA 3D viewer 文档原文（LIR regions shown as cartoons; cLIR residues highlighted；gradient preset 每链浅/深两档）、LIVIA .cxc 脚本（同惯例）、AFM-LIS LIR/cLIR 定义。设计决策：作为 color-mode 第四选项（confidence/spectrum/chain/interface/lir），门控 = 主模型 + interfaceScores 有 lirRanges&clirRanges（#34 数据），采样视图与无区间回退按链（与 interface 模式同回退阶梯，select 的 chain option selected 逻辑三态）；浅/深混色为链色调 lighten 0.40 / darken 0.30（shadeHex，LIVIA 用固定 teal/coral 对，本工具保持既有链调色板可辨识性——同一惯例换本库配色，注释声明）；cartoon/stick 字面色走 addStyle（LIR 先、cLIR 后——cLIR⊆LIR，后到覆盖共享原子），surface 无逐原子样式走 colorfunc；区间→残基号经 residues 数组解析且链身份校验（错位不上错色）；灰 #8e9ca6 与界面着色同灰（同一「非参与」语义不引入第二灰阶）。

1. [完成] web/app.js 模板：lirData 门控 + LIR/cLIR option（title 注 LIVIA gradient 惯例与 Cα 变体）+ chain option 回退三态。
2. [完成] web/app.js：shadeHex 混色助手 + lirSelection()（区间→残基号→逐链 Set，链校验守卫）。
3. [完成] web/app.js applyViewerStyle：lir 分支（三段回退）+ addStyle 块（LIR 浅先铺、cLIR 深后铺）。
4. [完成] 测试 browser_ranked_models（30→31 项）：job-r 原子级颜色断言（cLIR/LIR-only/非 LIR 三段精确 hex）；job-m 与采样视图 option 缺席负例。README 功能句 + model-ui 31 项计数。

验证计划：browser 红→绿 31/31 + node --check + 全量后端 unittest（零后端改动回归确认）+ SEC-GREP diff-scoped。

验证结果：红 lir option 0≠1 → 绿 31/31 首跑过（原子颜色精确值验证 shadeHex 数学与 6 原子模型推断）；npm run check exit 0；SEC-GREP CLEAN（"task-actions" 子串误报）。

## 2026-11-09 持续迭代：LIpDockQ/LIpDockQ2 cLIR 限定分（#37）

#34/#35 落了 LIR/cLIR 集与 LIpLDDT/cLIpLDDT，但 pDockQ/pDockQ2 chips 仍按纯几何界面计——LIVIA 的核心洞察「contacts the PAE does not support no longer count」未落地。研究：Exa 限流、通用搜索空，改 gh api 取 flyark/LIVIA python/lis.py 权威实现逐行核证（either_contact=接触∩(PAE≤12 任一向)；N=合格格每格一次；cLIpLDDT 按 cLIR 数加权；N=0 字面 0.0 特判；LIpDockQ2 同格逐方向 decay×pLDDT、pLDDT 按格重复、逐方向 valid-mask、裸值两向均值）。设计决策：积累放 pdockq_stats 同 pass（directed 全量 PAE 已随机可取，零二次遍历）；lipdockqn 恒出（计数不需 pLDDT）；lipdockq 需 clipLddt（沿 #35 逐集 all-or-nothing，不采 LIVIA 单侧 NaN 零权 local fix——缺即缺席）；lipdockq2 两方向全无 valid 格时缺席而非仿参考 0.0（CIF 无 B-factor=缺数据非无界面结论，诚实偏差入 tooltip/ledger）；分带复用 pdockqBand/pdockq2Band（同 DockQ 族刻度）。

1. [完成] backend/tests/test_result_artifacts.py：test_interface_scores_carry_lipdockq_family 七场景（主例/非对称单向/缺 A0 pLDDT/PAE 不支持 0.0/无接触缺席/全缺缺席），字面量 python 复算；两处 exact-equality dict +lipdockqn:1。
2. [完成] backend/parsers.py：pdockq_stats 积累（lipdockq_n + 逐方向 lipdockq2_{plddt,decay,n}）+ stats 块 emission（N=0 特判 / clipLddt 加权 / 两向均值）。
3. [完成] web/app.js：chips LIpDockQ/LIpDockQ2（pdockqBand/pdockq2Band 分带）+ tooltip 口径句。
4. [完成] tests/browser_ranked_models.cjs：job-r fixture +lipdockq/lipdockq2/lipdockqn、chips/tooltip 断言、ipsae-mid 1→3、checks 31→32。
5. [完成] 验证链：后端 335 unittest 全绿（334→335）、browser 32/32、node --check 过、SEC-GREP diff-scoped CLEAN、README（line 57 LIpDockQ 句 + model-ui 32 项）与双 ledger 更新。

## 2026-11-09 持续迭代：actifpTM 界面 pTM（#38）

LIVIA lis.py（#37 研究副产物）自带 calc_actifptm，bench 第一候选直接落地。研究：web-search-prime 确认 Varga et al. 2025 Bioinformatics 41(3):btaf107 原始论文（ipTM 的界面残基聚焦修正）+ lis.py 近似实现逐行核证 + livia-util.js 确认无分带惯例。设计决策：积累放 pdockq_stats 同 pass（接触格一次遍历）；d0 全复合物长含 19 钳制（短复合物负立方根防御，测试直接覆盖）；方向聚合取最大（ipTM 同式，与 LIS/pDockQ2 的均值/最大口径差异如实入 tooltip）；两方向全无 PAE 支持接触格则键缺席（沿 #37 诚实偏差，不仿参考 0.0）；前端朴素 span 不发明分带。

1. [完成] backend/tests/test_result_artifacts.py：test_interface_scores_carry_actifptm（主例/非对称/无接触缺席，字面量 python 复算）；两处 exact dict +actifptm。
2. [完成] backend/parsers.py：actif_d0 预计算 + actif_rows 积累 + emission（行均值最大 × 方向最大）。
3. [完成] web/app.js：actifpTM chip（朴素 span）+ tooltip 口径句（Varga 2025 引用 + LIVIA 近似声明）。
4. [完成] tests/browser_ranked_models.cjs：fixture +actifptm、chips/tooltip 断言、checks 32→33。
5. [完成] 验证链：后端全量 336 绿（335→336）、browser 33/33、node --check 过、SEC-GREP CLEAN、README（actifpTM 句 + model-ui 33 项）与双 ledger 更新。

## 2026-11-09 持续迭代：界面指标 CSV 导出（#39）

#33–#38 把 LIVIA 度量族全部落进 chips，但只能看不能导——LIVIA 的核心交付物是逐链对 CSV（CSV_HEADER 已在 #37 研究中取回）。设计决策：前端-only（数据全在 result），31 列按本工具 schema 适配 LIVIA 列族（无 per-direction 列不虚设）；UTF-8 BOM + CRLF + RFC 4180 转义（Excel 友好）；缺失留空不猜测；按钮门控 iscores 非空（单链任务不出现）；与渲染同源（state.job.result）避免双份过滤逻辑漂移。

1. [完成] tests/browser_ranked_models.cjs：job-m 负例 + job-r 下载事件/文件名/逐列行断言（BOM 剥离后 ^name 匹配），checks 33→34。
2. [完成] web/app.js：downloadInterfaceCsv + chips 面板按钮 + #export-job 同区 handler。
3. [完成] 验证链：browser 34/34、node --check 过、SEC-GREP CLEAN、README（CSV 句 + model-ui 34 项）与双 ledger。后端零触碰。

## 2026-11-09 持续迭代：序列条 LIR/cLIR 双色顶条（#40）

#36 把 LIR/cLIR 双色落进 3D，序列条只有接触下划线（#21）。设计决策：复用 lirSelection() 同一守卫与 #36 同源色值（markPalette+shadeHex，零新调色逻辑）；cLIR 子集优先取暗条（与 3D colorfunc 判定序一致）；顶条与下划线两通道正交（LIS 隶属 vs 物理接触）；图例内联样式、零 CSS 文件改动；前端-only 无后端触碰。

1. [完成] tests/browser_ranked_models.cjs：nth 精确断言（A2 暗条 cLIR/A4 亮条 LIR/A1 无条 + title 后缀 + 图例计数），job-m 负例无图例，checks 34→35。
2. [完成] web/app.js renderSequence：lirSelection 复用、逐残基 strip、title 追加、.sequence-lir-legend 图例。
3. [完成] 验证链：browser 35/35、node --check 过、SEC-GREP CLEAN、README（序列条句扩展 + model-ui 35 项）与双 ledger。

## 2026-11-09 持续迭代：LIR 显示精修参数（#41）

LIVIA 对齐收官项：显示层 LIR 段精修。设计决策：displayLirSelection 包装（消费点统一切换、raw 口径不动分数/CSV/tooltip）；cLIR⊆LIR 不变量（桥接不造接触、剔除带走段内 cLIR——about.html 原文语义）；全剔除返回 null 走既有「无数据回退按链着色」阶梯；参数为视图状态跨导航持久；Apply 走 renderMain 全量重渲惯例。

1. [完成] tests/browser_ranked_models.cjs：函数级 5 断言 + min5 全剔除降级（序列条/图例/3D）+ 导航持久 + min3 恢复（viewer 15s 重建等待 + lir 模式断言），job-m 负例，checks 35→36。
2. [完成] web/app.js：refineLirSegments/clampLirParam/displayLirSelection 三 helper、三消费点切换、#lir-display-params 控件 + Apply 处理器、state 默认 10/3。
3. [完成] 验证链：browser 36/36 绿×2、node --check 过、SEC-GREP CLEAN（仅 sk-actions 类名子串误报）、README（LIR 精修句 + model-ui 36 项）与双 ledger。后端零触碰。

## 2026-11-09 持续迭代：逐残基链内 LIS 曲线（#42）

LIVIA 论文侧尚未对齐的「逐残基链内 LIS 图」。定义从 dimer.html 权威实现钉死：同链双向对称化 PAE 均值、≤12 Å 计入 1−PAE/12、分母恒为链长−1（缺失格计 0、跨链不计、单残基链 0）。设计决策：前端-only（result.pae 内联矩阵已可用）；挂在 renderConfidence 与 pLDDT 曲线同面板；采样视图隐藏（PAE 属主模型）；token 轴 artifact 不自动拉全量（有界预览原则不变）；顶层 CHAIN_COLORS 常量（避 #40 局部作用域坑）。

1. [完成] tests/browser_pae_lazy.cjs：5×5 三链夹具函数级 deepEqual（手算 7/12、1/6、0）+ 4 边缘负例 + UI 计数/图例/负 mount，checks 21→22。
2. [完成] web/app.js：intraChainLisSeries + renderIntraLisChart + renderConfidence 集成（sampleCurve 守卫、副标题）。
3. [完成] 验证链：pae_lazy 22/22 绿×2、ranked 36/36 回归、node --check 过、SEC-GREP CLEAN（artifact-token prose 子串误报）、README 分析句扩展与双 ledger。后端零触碰。

## 2026-11-09 持续迭代：链对分数矩阵（#43）

LIVIA universal 的 Score Matrix：下/上三角独立选分数。设计决策：无 iLISA（无 LIA 面积计数）→ 上三角默认 ipSAE 且 tooltip 如实标注代替关系；对角线复用 #42 intraChainLisSeries；select 就地重渲 body（避免 renderMain 的 viewer 重建秒级开销）；>8 链截断注明；缺失分数 '—' 不猜。

1. [完成] tests/browser_pae_lazy.cjs：3 链夹具 9 格逐格断言 + 双三角切换（含缺失分数 '—'）+ 对角线 μ 值 + 单链负例；修 mount() chains 覆盖坑（默认值前置展开），checks 22→23。
2. [完成] web/app.js：SCORE_MATRIX_METRICS + scoreMatrixGridHtml + renderScoreMatrix + renderChainConfidence 集成（守卫加 iscores）+ state 默认 + bindViewEvents 双 select 就地重渲。
3. [完成] 验证链：pae_lazy 23/23 绿×2、ranked 36/36 回归、npm run check 过、SEC-GREP CLEAN、README 矩阵句与双 ledger。后端零触碰。

## 2026-11-09 持续迭代：分数矩阵 iLIA/iLISA 选项（#44）

补 #43 留下的 iLISA 缺口——核证发现后端 #33 起已计算 lia/clia/ilia/ilisa（#43「未计算」表述为事实错误，一并修正）。设计决策：面积量纲按矩阵内相对值着色（vmax 归一，图例注明）；默认上三角切 iLISA 与 LIVIA 默认完全对齐；文本 toFixed(1) 同 LIVIA CSV。

1. [完成] tests/browser_pae_lazy.cjs：fixture 增 ilia/ilisa + 默认 iLISA 逐格断言 + 相对着色 alpha 断言 + ipsae/lis/ilia/actifptm 切换链，checks 数不变 23。
2. [完成] web/app.js：SCORE_MATRIX_METRICS 增 ilia/ilisa（relative）、默认 UR=ilisa、grid 预扫+vmax 重构、tooltip/图例修正。
3. [完成] 验证链：pae_lazy 23/23 绿×2、ranked 36/36 回归、npm run check 过、SEC-GREP CLEAN、README 修正 + 双 ledger。后端零触碰。

## 2026-11-09 持续迭代：分数矩阵指标全量对齐（#45）

补齐 LIVIA pairs 表 14 指标中可得的全集：+pDockQ/pDockQ2（0-1 直接着色）+LIR/cLIR 两链合计计数（relative 相对着色）= 13 项，唯 pair 级 ipTM 无引擎数据源、README 如实注明不虚构。

1. [完成] tests/browser_pae_lazy.cjs：fixture 增 pdockq/pdockq2/lir/clir + pdockq 部分缺失对断言 + lir/clir 计数逐格断言 + 图例注记断言。
2. [完成] web/app.js：SCORE_MATRIX_METRICS +4 定义、图例注记扩展。
3. [完成] 验证链：pae_lazy 23/23 绿×2、ranked 36/36、node --check 过、SEC-GREP 0 命中、README + 双 ledger。后端零触碰。

## 迭代 #46（完成）：Boltz .npz / Chai-1 .npy PAE 导入

对齐 LIVIA 导入面（drop zone 接受 .npz/.npy；Boltz 输出 pae_*_model_*.npz、Chai-1 通用 .npy），本工具此前仅接受 JSON PAE。

1. [完成] RED：backend/tests/test_pae_numpy_import.py 12 用例（npy/npz 全语义 + 载荷校验负例 + 直调解析器报错）。
2. [完成] GREEN：backend/parsers.py parse_pae_npy/parse_pae_npz（numpy.lib.format 官方规范、stdlib-only、object dtype 拒绝、fortran 转置、npz 成员选择不猜测）；server.py confidenceBinary 载荷并入既有 confidence 下游（对齐守卫/接触/LIS 全管线复用 + 原始二进制 artifact）。
3. [完成] 前端：app.js .npz/.npy 二进制分支（分块 base64）、index.html accept 与文案。
4. [完成] 验证链：后端 375 tests OK、npm run check、双 browser 套件绿、SEC-GREP 0 实命中、README + progress.md + task_plan.md。

## 迭代 #47（完成）：ChimeraX / PyMOL LIR 可视化脚本导出

LIVIA 核心交付物对齐：分析结果一键产出 ChimeraX .cxc / PyMOL .pml 着色脚本（LIVIA grayNonLir 惯例），脚本色与三维 LIR/cLIR 着色同源。

1. [完成] RED：tests/browser_viz_scripts.cjs（cxc/pml 命令逐条、精修参数流入、下载契约、无区间负例）。
2. [完成] GREEN：web/app.js 7 顶层函数（vizRangeRuns/vizCxcSpec/vizPmlSpec/vizHexToRgbFloat/vizStructureFilename/vizScriptBase/buildCxcScript/buildPmlScript）+ lir-display-params 双按钮 + 下载接线。
3. [完成] 验证链：viz-scripts 5/5 绿、pae_lazy 23/23 绿×2、ranked 36/36 回归、npm run check、SEC-GREP 0 实命中（sk-actions=task-actions 良性子串）、README + progress.md + task_plan.md。后端零触碰。partial（裁剪结构）变体留作后续。

## 迭代 #48（完成）：partial 变体——裁剪结构 + 指向裁剪文件的脚本

补齐 #47 留下的 LIVIA partial 变体：仅保留精修后 LIR 残基的裁剪结构下载（无 LIR 链整链不保留、残基号原序号），脚本指向 -lir 文件并逐链 spec-show LIR 段；PDB/CIF 双格式。

1. [完成] RED：viz-scripts 增 4 断言组（trimPdb/trimCif 单元、keepMap、partial 脚本、select+裁剪下载 UI 契约）。
2. [完成] GREEN：trimPdbText/trimCifText/buildLirKeepMap + 生成器 {partial} 选项 + select/裁剪结构按钮与接线。
3. [完成] 验证链：viz 9/9、pae_lazy 23/23、ranked 36/36、npm run check、SEC-GREP 0 命中、README + progress.md + task_plan.md。后端零触碰。

## 迭代 #49（完成）：PAE 热图矩阵色带选择器

PAE/LIS/cLIS 热图色带可选（LIVIA map colors 惯例）：默认绿带像素不变，新增 蓝-白-红（LIVIA bwr）/ Blues / Viridis / 灰阶；PAE 与 LIS/cLIS 视图各自记忆（localStorage），未知值回退默认。

1. [完成] RED：新建 browser_pae_scales.cjs（7 检查：默认像素不变、五调色板锚点像素、bwr 中点、LIS 独立记忆、模式切换恢复、跨重挂载持久、未知值回退）。
2. [完成] GREEN：pae-viewer.js 增 scaleStops/scaleRamp/bwrColor/loadScale + paint 可靠性统一参数 + 选择器与图例同步 + change 接线。
3. [完成] 验证链：pae-scales 7/7、pae_lazy 23/23、viz 9/9、ranked 36/36、npm run check、SEC-GREP、README + progress.md + task_plan.md。后端零触碰。

LIR 截断口径可调（LIVIA Cutoffs 惯例）：内联 PAE + 结构 Cα 前端复算 LIS 族与 LIR/cLIR 显示集，存储分数保持 12/8。

1. [完成] RED：新建 browser_lir_cutoffs.cjs（10 检查：12/8 后端逐字段平价锚点、接触 10/PAE 13 变体、5 Å 严格边界+精修联动、读数、重置、双拒绝路径、artifact 隐藏）。
2. [完成] GREEN：app.js 增 clampCutoffParam/parseStructureCas/computeLirCutoffs/applyLirCutoffs + lirSelection override + 工具条控件 + chips 读数 + apply/reset 处理器。
3. [完成] 验证链：lir-cutoffs 10/10、viz 9/9、pae_lazy 23/23、ranked 36/36、pae_scales 7/7、npm run check、SEC-GREP、README + progress.md + task_plan.md。后端零触碰。
1. [完成] RED：新建 browser_compressed_import.cjs（10 检查：STORE 整包配对、位 3 数据描述符、.gz 透明解压、置信度 .gz、zip 内 .npz 字节往返、多结构/无结构/加密/method 12/解压炸弹五类拒绝）。
2. [完成] GREEN：app.js 增 decompressBytes/gunzipBytes/zipCentralEntries/readZipEntry + prepareImport 异步化（zip 条目自动配对、成员清单）+ importStructure attachments 合集；index.html accept/info-note。
3. [完成] 验证链：compressed-import 10/10、lir-cutoffs 10/10、viz 9/9、model 36/36、pae_scales 7/7、storage 12/12、npm run check、真实后端 test:ui 12/12、SEC-GREP、README + progress.md + task_plan.md。后端零触碰。
1. [完成] RED：新建 browser_dockq_compare.cjs（13 检查：卡渲染/参考选择器/默认受体链、缺链、编号错位、404、无接触、同链六类拒绝、恒等 DockQ 1、+10 Å Fnat 0/LRMSD 10/Incorrect、刚体不变性、+1 Å Fnat 1/LRMSD 1、+(2,2) 边界 Fnat 0.5/LRMSD √8、读数可见、单链无卡）。
2. [完成] GREEN：app.js 增 jacobiMaxEigen4/kabschFit/kabschRmsdWith/crossChainContacts/computeDockqComparison/renderDockqCard + 事件接线 + state 四字段；styles.css 卡样式；package.json 注册 test:dockq-compare。
3. [完成] 验证链：dockq-compare 13/13、lir-cutoffs 10/10、compressed-import 10/10、model 36/36、viz 9/9、pae_scales 7/7、npm run check、SEC-GREP、README + progress.md + task_plan.md。后端零触碰。
