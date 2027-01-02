import type { ReactNode } from "react";

import { PageContainer } from "@/components/layout/PageContainer";
import { Section } from "@/components/layout/Section";
import { CodeBlock } from "@/components/share/CodeBlock";
import { nodeLinkExample, SECRET_VARIABLE } from "@/domain/share";

const TOPICS = [
  { id: "basics", title: "Projects and tools" },
  { id: "javascript", title: "JavaScript tools" },
  { id: "python", title: "Python tools" },
  { id: "http", title: "HTTP tools" },
  { id: "runs", title: "When a tool fails" },
  { id: "modes", title: "Classic, Graph and approvals" },
  { id: "openapi", title: "Import tools from an API file" },
  { id: "documents", title: "Documents" },
  { id: "share", title: "Share links" },
  { id: "users", title: "Signed-in users" },
  { id: "api", title: "Call a project from your app" },
] as const;

const JAVASCRIPT_EXAMPLE = `async function executeNode(inputs) {
  const id = encodeURIComponent(inputs.order_id);
  const response = await fetch(\`https://api.example.com/orders/\${id}\`);
  if (!response.ok) throw new Error(\`Orders API returned \${response.status}\`);
  const order = await response.json();
  return { status: order.status };
}`;

const PYTHON_EXAMPLE = `def execute_node(inputs):
    total = inputs["price"] * inputs["quantity"]
    return {"total": round(total, 2)}`;

const HTTP_EXAMPLE = `Method:         GET
URL:            {{env:SHOP_API_URL}}/orders/{{order_id}}
Query values:   { "include": "{{include}}" }
Headers:        { "Authorization": "Bearer {{env:SHOP_API_KEY}}" }`;

const CURL_EXAMPLE = `curl -X POST "https://your-server.example.com/api/chat" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -d '{
    "project_api_id": "YOUR_PROJECT_ID",
    "user_message": "Where is order 1042?",
    "session_id": "user-7"
  }'`;

const JAVASCRIPT_MODULES = "http, https, url, querystring, crypto, buffer, stream, util, events, path, zlib";
const PYTHON_MODULES =
  "json, re, math, datetime, time, uuid, hashlib, base64, urllib, http, typing, collections, itertools, functools, decimal, statistics, copy, string, html, xml, email, asyncio";

function Code({ children }: { children: ReactNode }) {
  return <code className="break-words rounded-sm bg-muted px-1 py-0.5 font-mono text-xs">{children}</code>;
}

function Topic({ id, children }: { id: (typeof TOPICS)[number]["id"]; children: ReactNode }) {
  return (
    <div id={id} className="scroll-mt-20 lg:scroll-mt-8">
      <Section title={TOPICS.find((topic) => topic.id === id)!.title}>
        <div className="space-y-3 text-sm leading-relaxed [&>p]:max-w-prose [&>ul]:max-w-prose [&>ul]:list-disc [&>ul]:space-y-1.5 [&>ul]:pl-5 [&_a]:underline [&_a]:underline-offset-4">
          {children}
        </div>
      </Section>
    </div>
  );
}

export default function Documentation() {
  return (
    <PageContainer title="Guide" description="How to build a project, write its tools, and call it from your own app.">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_14rem]">
        <nav aria-label="On this page" className="lg:sticky lg:top-8 lg:order-last lg:self-start">
          <p className="text-sm font-medium">On this page</p>
          <ul className="mt-1 text-sm">
            {TOPICS.map((topic) => (
              <li key={topic.id}>
                <a
                  href={`#${topic.id}`}
                  className="flex min-h-11 items-center text-muted-foreground hover:text-foreground hover:underline lg:min-h-7"
                >
                  {topic.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-10">
          <Topic id="basics">
            <p>
              A project is one assistant: a prompt, a model, and the tools it may use. A tool is one action the model
              can ask for, such as looking up an order. The API calls a tool a "node".
            </p>
            <p>
              The model chooses a tool from its name, description and inputs, so say in the description when it should
              be used. A tool name can contain letters, numbers and underscores.
            </p>
            <p>To try a project, open it and send a message in its chat. If a tool ran, the reply shows which one.</p>
          </Topic>

          <Topic id="javascript">
            <p>
              Define <Code>executeNode</Code>. It receives the inputs as an object, and what it returns is the result.
            </p>
            <CodeBlock label="JavaScript example, with the input order_id" code={JAVASCRIPT_EXAMPLE} />
            <p>
              <Code>fetch</Code> is available. <Code>require()</Code> can load only these Node.js modules:{" "}
              {JAVASCRIPT_MODULES}. Packages from npm, such as axios, cannot be loaded.
            </p>
          </Topic>

          <Topic id="python">
            <p>
              Define <Code>execute_node</Code>. It receives the inputs as a dictionary.
            </p>
            <CodeBlock label="Python example, with the inputs price and quantity" code={PYTHON_EXAMPLE} />
            <p>
              Code can import only these standard library modules: {PYTHON_MODULES}. Packages from pip, such as
              requests, cannot be imported. Use <Code>urllib.request</Code> to call a URL.
            </p>
          </Topic>

          <Topic id="http">
            <p>An HTTP tool sends one request and needs no code.</p>
            <CodeBlock label="HTTP example, with the inputs order_id and include" code={HTTP_EXAMPLE} />
            <ul>
              <li>
                <Code>{"{{field}}"}</Code> is replaced by the input with that name. It works in the URL, query
                values, headers and body.
              </li>
              <li>
                <Code>{"{{env:VAR}}"}</Code> is replaced by an environment variable on the API server. Use it for
                addresses and keys, so they are not stored in the project. If the variable is not set, the request is
                not sent and the run fails.
              </li>
              <li>
                <Code>{"{{user.id}}"}</Code>, <Code>{"{{user.email}}"}</Code>, <Code>{"{{user.name}}"}</Code> and{" "}
                <Code>{"{{user.token}}"}</Code> are replaced by details of the <a href="#users">signed-in user</a>. The
                assistant never sees them.
              </li>
              <li>
                Query values are added to the URL for every method. The body is sent as JSON, but not with GET, DELETE
                and HEAD. For those three it becomes the query string if there are no query values.
              </li>
              <li>If you leave the body blank, all inputs are sent.</li>
              <li>
                A query value, header or body field that is only a placeholder, such as{" "}
                <Code>{'"{{include}}"'}</Code>, is left out when that input is missing.
              </li>
              <li>
                By default, body values are sent as text. Choose "Keep numbers, true or false, and lists as they are" if
                your API needs their real types.
              </li>
            </ul>
          </Topic>

          <Topic id="runs">
            <ul>
              <li>
                A run counts as failed when the code throws an error, when it returns an object with{" "}
                <Code>success</Code> set to false, or when an HTTP tool gets an error status.
              </li>
              <li>By default, a run is stopped after about 30 seconds. The server can change this.</li>
              <li>
                By default, a run that fails with a timeout or network error is tried once more. Make tools that change
                data safe to run twice. Tools that need approval, and HTTP tools that do not use GET or HEAD, are not
                tried again.
              </li>
            </ul>
          </Topic>

          <Topic id="modes">
            <p>Each project uses one of two modes. You choose it when you create or edit the project.</p>
            <ul>
              <li>
                <strong className="font-semibold">Classic</strong> runs at most one tool for each message. It ignores
                the approval setting, so every tool runs without asking.
              </li>
              <li>
                <strong className="font-semibold">Graph</strong> can run several tools, one step after another, before
                it replies. It also supports approvals, specialist agents and MCP servers. It needs a provider that uses
                the OpenAI Chat Completions format.
              </li>
            </ul>
            <p>
              In a Graph project, a tool marked as needing approval does not run until a person decides. The chat shows
              the tool and its values, with the buttons "Approve and run" and "Reject". If you reject it, the tool does
              not run and the model is told so.
            </p>
          </Topic>

          <Topic id="openapi">
            <p>
              If your API has an OpenAPI or Swagger file, you do not have to write tools by hand. Open the Tools tab of a
              project and choose "Import from API file". Paste the file, choose it, or give its address.
            </p>
            <ul>
              <li>Each operation you choose becomes one HTTP tool, which you can edit afterwards.</li>
              <li>
                Operations that need a file upload, form data or a cookie cannot be used. The list shows the reason.
              </li>
              <li>
                To sign in to the API, use each user's own token, or one key saved on the server as an environment
                variable. Never type a real key into the form.
              </li>
              <li>
                Tie inputs such as <Code>user_id</Code> or <Code>customer_id</Code> to the signed-in user. The server then
                fills them in, and nobody can ask for another person's data by naming a different id. An id inside an
                object or a list cannot be tied to the user.
              </li>
              <li>Tools that change data ask for approval unless you turn that off. This needs Graph mode.</li>
              <li>A tool whose name already exists in the project is skipped, not replaced.</li>
            </ul>
          </Topic>

          <Topic id="documents">
            <p>
              Add files in the Documents tab, and the assistant can search them to answer. The answer names the file it
              came from. Documents are used only in Graph mode.
            </p>
            <ul>
              <li>PDF, DOCX, TXT, MD and CSV files work, up to 10 MB each. A PDF can have up to 300 pages.</li>
              <li>Scanned pages without text do not work, because the text in pictures is not read.</li>
              <li>
                "Word search only" means that the file is found by the words in it, not by meaning. This happens when no
                provider of the project could prepare the file for search by meaning.
              </li>
              <li>
                Documents you add here can be used in every chat of the project. Files a visitor adds through a share link
                are used only in that visitor's chat.
              </li>
            </ul>
          </Topic>

          <Topic id="share">
            <p>
              A share link opens a page with only a chat. Create one in the Share tab of a project. It needs Graph mode.
            </p>
            <ul>
              <li>
                "Anyone with the link" needs no sign-in. Use it for general questions and documents. Tools that need to
                know the user do not work there.
              </li>
              <li>"Only users my website has signed in" lets in only people your own server has signed in.</li>
              <li>
                Limits cap how many messages one person and all people together can send, and how many files one person can
                keep. Days are counted in UTC.
              </li>
              <li>You can switch a link off, give it an end date, or delete it. It then stops working at once.</li>
              <li>
                Visitors do not see tool names, results or approvals. If a tool needs approval, they are told that your
                team is checking, and the answer appears in their chat after you decide.
              </li>
            </ul>
          </Topic>

          <Topic id="users">
            <p>
              For a signed link, your server creates a short-lived token that says who the user is, and sends the user to
              the link with that token after <Code>#token=</Code>. The token is a JWT, signed with HS256 and the signing
              secret of the link.
            </p>
            <CodeBlock label="Node.js example" code={nodeLinkExample("https://your-address.example.com/c/YOUR_LINK")} />
            <ul>
              <li>
                Run this code on your server, never in the browser. Keep the secret in an environment variable such as{" "}
                <Code>{SECRET_VARIABLE}</Code>.
              </li>
              <li>
                <Code>sub</Code> is the user id and <Code>exp</Code> is when the token ends, at most 24 hours ahead. Both
                are required. <Code>name</Code>, <Code>email</Code> and <Code>api_token</Code> are optional.
              </li>
              <li>
                Tools can use these values as <Code>{"{{user.id}}"}</Code>, <Code>{"{{user.name}}"}</Code>,{" "}
                <Code>{"{{user.email}}"}</Code> and <Code>{"{{user.token}}"}</Code>. The last one is{" "}
                <Code>api_token</Code>, the user's own token for your API.
              </li>
              <li>
                To keep each person to their own data, prefer the header{" "}
                <Code>{"Authorization: Bearer {{user.token}}"}</Code> over sending <Code>{"{{user.id}}"}</Code>. Your API
                then checks for itself, on every call, who is asking. An id alone works only if your API trusts Perfect
                Engine to send the right one.
              </li>
              <li>
                The secret is shown once. If it is lost or leaked, replace it in the Share tab. Everyone who uses the link
                is then signed out.
              </li>
              <li>To see the chat as one of your users, choose "Try it as a user" next to the link.</li>
            </ul>
          </Topic>

          <Topic id="api">
            <p>
              Send each message to <Code>/api/chat</Code>. The project ID is the part after <Code>/projects/</Code> in
              the address of the project page.
            </p>
            <CodeBlock label="Send a message with curl" code={CURL_EXAMPLE} />
            <ul>
              <li>
                The reply text is in <Code>bot_response</Code>. If a tool ran, its name is in{" "}
                <Code>node_executed</Code> and its result in <Code>node_result</Code>.
              </li>
              <li>
                To continue the conversation, send the returned <Code>conversation_id</Code> with the next message.
              </li>
              <li>
                Or send your own <Code>session_id</Code> for each user, and each user keeps their own conversation. With
                neither, every message starts a new one. Send <Code>"force_new": true</Code> to start over.
              </li>
              <li>
                Get a token by sending <Code>email</Code> and <Code>password</Code> to <Code>/api/auth/login</Code>. Use
                the <Code>access_token</Code> it returns. <Code>expires_in</Code> says how many seconds it lasts.
              </li>
              <li>
                The token gives full access to every project. Keep it on your own server and never put it in a web page
                or mobile app.
              </li>
              <li>
                In a Graph project, <Code>status</Code> can be <Code>awaiting_approval</Code>. Send{" "}
                <Code>{'{"approved": true}'}</Code> or <Code>{'{"approved": false}'}</Code> to{" "}
                <Code>/api/agent/runs/CONVERSATION_ID/resume</Code> to continue.
              </li>
            </ul>
          </Topic>
        </div>
      </div>
    </PageContainer>
  );
}
