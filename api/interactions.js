import nacl from "tweetnacl";

export const config = { api: { bodyParser: false } };

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

function reply(res, data) {
  res.status(200).json(data);
}

function makeScript(theme) {
  return [
    `テーマ：${theme}`,
    `今回は「${theme}」について紹介します。`,
    "まず知っておきたいポイントを、わかりやすく見ていきましょう。",
    "大切なポイントを整理して、ぜひ参考にしてみてください。",
    "最後まで見てくれてありがとうございます！"
  ];
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).send("Method Not Allowed");
  const publicKey = process.env.DISCORD_PUBLIC_KEY;
  if (!publicKey) return res.status(500).send("DISCORD_PUBLIC_KEY is not configured");

  const signature = req.headers["x-signature-ed25519"];
  const timestamp = req.headers["x-signature-timestamp"];
  if (!signature || !timestamp) return res.status(401).send("Missing signature");

  const body = await readBody(req);
  const valid = nacl.sign.detached.verify(
    Buffer.concat([Buffer.from(timestamp), body]),
    Buffer.from(signature, "hex"),
    Buffer.from(publicKey, "hex")
  );
  if (!valid) return res.status(401).send("Invalid request signature");

  let interaction;
  try { interaction = JSON.parse(body.toString("utf8")); }
  catch { return res.status(400).send("Invalid JSON"); }

  if (interaction.type === 1) return reply(res, { type: 1 });
  if (interaction.type !== 2) return reply(res, { type: 4, data: { content: "この操作には対応していません。", flags: 64 } });

  const name = interaction.data?.name;
  const theme = interaction.data?.options?.find(o => o.name === "theme")?.value?.trim();

  if (name === "idea") {
    return reply(res, { type: 4, data: { content: "🎬 動画アイデア案\n1. 初心者向けの基本解説\n2. よくある疑問を3つ紹介\n3. 1分でわかる豆知識" } });
  }
  if (name === "script" && theme) {
    return reply(res, { type: 4, data: { content: makeScript(theme).join("\n\n").slice(0, 1900) } });
  }
  if (name === "shorts" || name === "video") {
    return reply(res, { type: 4, data: { content: `「${theme || "テーマ未設定"}」の${name === "shorts" ? "Shorts" : "通常動画"}用の台本案を作る準備はできたよ。\n\n現在のVercel版は台本・アイデア生成まで対応。MP4動画ファイルの生成とYouTube投稿は、動画保存先とGoogle OAuthの追加設定が必要だよ。` } });
  }
  if (name === "upload") {
    return reply(res, { type: 4, data: { content: "YouTube投稿機能はまだ接続されていません。Google OAuthと動画ファイル保存機能の設定が必要です。", flags: 64 } });
  }
  if (name === "status") {
    return reply(res, { type: 4, data: { content: "🟢 Discord Interaction API は稼働中です。\n動画ファイル生成・YouTube投稿：未設定" } });
  }
  return reply(res, { type: 4, data: { content: "コマンドが見つかりません。", flags: 64 } });
}
