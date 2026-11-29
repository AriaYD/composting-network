# 前端开发约定

界面的唯一标准是 `design/canvas/Web*.dc.html`。实现页面就是把设计稿的模板逐元素搬成 React，把 `renderVals()` 里的示例数据换成接口数据。

## 还原设计稿

- **DOM 结构、类名、文案、图标、内联 style 都照设计稿原样搬**，不增删元素，不改文案，不换图标，不调间距颜色。
- 设计稿语法对应：`<sc-if value="{{ x }}">` → `{x && …}`；`<sc-for list="{{ arr }}" as="it">` → `arr.map(...)`；`{{ x }}` → `{x}`；`onClick="{{ fn }}"` → `onClick={fn}`；`class` → `className`；内联 `style="a: b"` → `style={{ a: 'b' }}`。
- `<span class="ms" aria-hidden="true">name</span>` 用 `<Icon name="name" />`（`components/ui.tsx`）。
- 页面之间的链接（设计稿里的 `href="WebXxx.dc.html"`）换成 `react-router-dom` 的 `<Link to>`，路由见 `src/App.tsx`。
- 文案只用中文。**不要添加任何解释性、说明性的文字**（提示语、帮助文字、副标题都不加），只保留设计稿里已有的文字。
- 设计稿里纯演示用的元素（「身份切换（演示）」等）只在 `config.demoMode` 为真时显示。

## 样式

- 公共外壳样式在 `src/styles/shell.css`（取自设计稿，各页相同），不要改。
- 每个页面的样式已经从对应设计稿抽到 `src/pages/<name>.css`，并用 CSS 嵌套限定在 `.pg-<name>` 里（因为不同设计稿里同名的类定义不同，必须隔离）。页面里 `import './<name>.css'`，并把同一个 `<name>` 传给 `<Shell page="<name>">`。
- 一般不需要改这些 CSS。接入真实数据必须补样式时，加在该文件末尾的 `}` 之前，写一行注释说明原因，沿用设计稿的颜色、圆角、字号。
- 设计稿没有的新页面：复用最接近的设计稿页面的样式作用域（例如表单页用 `task-publish`），需要的补充样式另写一个 css 文件，同样限定在自己的 `.pg-xxx` 下或使用不冲突的类名。

## 数据

- 接口文档：`docs/API.md`。调用用 `lib/api.ts` 的 `api.get/post/put/patch/del/upload`，出错抛 `ApiError`（`status`、`code`、`message`，`message` 是可直接展示的中文）。
- 用 `@tanstack/react-query`：`useQuery` 读，`useMutation` 写，写完用 `queryClient.invalidateQueries` 刷新相关查询。
- 当前用户：`const { me, config } = useMe()`（`lib/auth.tsx`）。`me` 为 `null` 表示未登录。
- 需要登录的操作（报名、领取、提问、点赞等）：`const requireLogin = useRequireLogin()`，在点击处理里 `if (!requireLogin()) return`，会跳到登录页并在登录后回到当前页。
- 界面上出现的用户一律是 `UserRef`，用 `<UserLink user={...} />` 渲染头像和名字（匿名用户自动显示「一位邻居」且不可点）。
- 加载中不显示骨架或转圈，直接等数据；加载失败或列表为空用 `<Empty>`（`components/ui.tsx`），文字要短。
- 提交失败时把 `errorText(e)` 显示在按钮附近，用 `<ErrorLine text={...} />`。

## 范例

`src/pages/Map.tsx`（对应 `WebMap.dc.html`）和 `src/pages/Login.tsx`（对应 `WebLogin.dc.html`）是已经完成的范例，其他页面照这个写法。

## 不要改的文件

`src/App.tsx`、`src/main.tsx`、`src/lib/*`、`src/components/Shell.tsx`、`src/components/ui.tsx`、`src/styles/shell.css`、`server/` 下的任何文件。需要共用的新组件就在 `src/components/` 下新建文件。
