# WhyBook 课程配置与示例题

## 已包含的课程

课程只决定教学范围、题型与候选标签。学生可同时选多个体系，保存题目时会把当时的课程、年级和版本一起保存。更改默认课程不应改写以往记录。以下配置共含 64 门预设课程，另支持自定义课程与年级。

| 体系 | 预设门数 | 可编辑的文件 |
| --- | ---: | --- |
| Advanced Placement (AP) | 20 | `src/curricula/ap.ts` |
| Primary School | 4 | `src/curricula/school.ts` |
| Middle School | 9 | `src/curricula/school.ts` |
| High School | 8 | `src/curricula/school.ts` |
| Mainland China Primary School | 5 | `src/curricula/china-primary.ts` |
| Mainland China Middle School | 9 | `src/curricula/china-middle.ts` |
| Mainland China High School | 9 | `src/curricula/china-high.ts` |
| Custom Curriculum | 自定义 | `src/curricula/custom.ts` |

所有显示名称、词汇和示例题使用英文。原题或学生自己填写的内容保留输入语言。通用学校课程按年龄段组织，各地区的学段划分存在差异，因此部分年级可以在相邻学段中选取。

## AP 资料范围

AP Chemistry、AP Calculus BC、AP Physics 1 和 AP Biology 有独立的主题词、教学重点和示例题。题型按课程配置。例如历史类可以使用 DBQ、SAQ 和 LEQ，理科以 MCQ、FRQ 为主。后台会结合用户选定课程和实际问题组合教学提示，详见 `server/prompts.ts`。

各 AP 课程提供 College Board 的 AP Central 课程页链接供核查。本版本使用通用学术主题，不声称已逐项对照某学年的 Course and Exam Description。版本标签含有 `Unverified`，`frameworkYear` 为 `null`。示例的单元标题、学习目标与参考作答由 WhyBook 编写，未采用官方试题、评分细则或官方编号。上线前应按学年复核相应文件和链接，再为核对过的内容新增带年份和来源的版本。WhyBook 与 College Board 没有官方关联。

## 查看九道示例

使用本地演示模式，以访客身份打开样题。每道题都保存原题、学生作答、逐步反馈、独立解法、提示和下次检查要点。演示题不会作为用户上传内容的识别或分析结果。

| 课程 | 示例 | 检查重点 |
| --- | --- | --- |
| High School Mathematics | Minimum of a Quadratic Function | 前两步正确，第三步遗漏区间限制，最小值为 0 |
| AP Chemistry | Chemical Equilibrium Shift | 区分论证缺失与平衡常数概念错误 |
| AP Physics 1 | Newton’s Second Law | 识别摩擦力方向错误，再检查加速度单位 |
| AP Biology | Cellular Respiration | 解释电子传递与质子梯度，辨析干扰项 |
| AP Calculus BC | A Limit Without L’Hôpital’s Rule | 接受正确的半角公式解法，并提供另一种方法 |
| Primary School Mathematics | Sharing a Tray of Brownies | 分数相加时保持相同的计数单位 |
| Middle School Mathematics | A Minus Sign Before Parentheses | 检查分配律中的负号及后续影响 |
| High School Physics | Speed at the Bottom of a Ramp | 区分斜面长和竖直高度 |
| High School Chemistry | Molarity After Dilution | 区分最终体积与加入的水量 |

## 维护与验证

在已有学段中增加课程时，选用新的 `slug`，填写英文名称、主题词和适用题型。如需特定教学规则，添加 `focus`。请保留已发布课程的标识，避免旧题的筛选与归类发生变化。

`src/curricula/samples-school.ts` 与 `samples-ap.ts` 存放原始示例内容。`samples.ts` 从作答步骤计算第一处错误并为每份样题生成独立副本。保存过的访客数据会保留原有内容。验证新增样题时，使用新的浏览器配置文件即可，无须删除已有笔记。

在项目根目录执行 `npx tsx --test tests/curricula.test.ts`，可验证课程标识、题型、内容语言、样题之间的数据隔离、首个错误步骤、正确作答和公式排版。此组测试不调用外部模型。
