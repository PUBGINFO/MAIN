// 관리자가 승인한 회원(users/{uid}.approved === true)만 영상을 볼 수 있다.
// 실제 접근 통제는 Firestore 규칙(firestore.rules)이 담당한다.
// 승인 안 된 계정은 videos 문서 자체를 읽지 못하므로 영상 주소를 받을 수 없다.
import { auth, db } from "/firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";

const msg = document.getElementById("msg");
const wrap = document.getElementById("player-wrap");
const wm = document.getElementById("wm");
const videoId = new URLSearchParams(location.search).get("v") || "";

function say(text, isErr) {
  msg.textContent = text;
  msg.className = "watch-msg" + (isErr ? " err" : "");
  msg.style.display = text ? "" : "none";
}

function startWatermark(text) {
  wm.textContent = text;
  const move = () => {
    wm.style.left = Math.random() * 65 + "%";
    wm.style.top = Math.random() * 85 + "%";
  };
  move();
  setInterval(move, 4000);
}

// 유튜브 일반/쇼츠/단축 주소를 iframe에서 재생되는 embed 주소로 바꾼다.
function toEmbedUrl(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\.|^m\./, "");
    let id = "";
    if (host === "youtu.be") id = u.pathname.slice(1);
    else if (host === "youtube.com") {
      if (u.pathname.startsWith("/shorts/")) id = u.pathname.split("/")[2];
      else if (u.pathname.startsWith("/embed/")) id = u.pathname.split("/")[2];
      else if (u.pathname.startsWith("/live/")) id = u.pathname.split("/")[2];
      else id = u.searchParams.get("v") || "";
    }
    if (/^[A-Za-z0-9_-]{6,20}$/.test(id)) {
      return "https://www.youtube.com/embed/" + id + "?rel=0&playsinline=1&controls=0&fs=0&disablekb=1&iv_load_policy=3";
    }
  } catch (_) {}
  return url;
}

function mountVideo(url) {
  url = toEmbedUrl(url);
  const isFile = /\.(mp4|webm|m3u8)(\?|$)/i.test(url);
  let node;
  if (isFile) {
    node = document.createElement("video");
    node.src = url;
    node.controls = true;
    node.playsInline = true;
    node.setAttribute("controlsList", "nodownload noremoteplayback");
    node.disablePictureInPicture = true;
    node.addEventListener("contextmenu", (e) => e.preventDefault());
  } else {
    node = document.createElement("iframe");
    node.src = url;
    node.allow = "autoplay; fullscreen; encrypted-media";
    node.allowFullscreen = true;
    node.referrerPolicy = "strict-origin";
  }
  wrap.prepend(node);
  wrap.style.display = "block";
}

onAuthStateChanged(auth, async (user) => {
  if (!user) return; // 로그인 이동은 auth.js가 처리

  if (!/^[A-Za-z0-9_-]{1,40}$/.test(videoId)) {
    say("잘못된 주소입니다.", true);
    return;
  }

  try {
    const me = await getDoc(doc(db, "users", user.uid));
    const profile = me.exists() ? me.data() : {};
    if (profile.role !== "admin" && profile.approved !== true) {
      say("영상 접근 승인 대기 중입니다. 관리자 승인 후 시청할 수 있습니다.", true);
      return;
    }

    const snap = await getDoc(doc(db, "videos", videoId));
    if (!snap.exists()) {
      say("존재하지 않는 영상입니다.", true);
      return;
    }

    const v = snap.data();
    document.getElementById("title").textContent = v.title || "영상 시청";
    say("");
    mountVideo(v.url);
    startWatermark("PUBG INFO");
  } catch (e) {
    console.error(e);
    say(e.code === "permission-denied" ? "시청 권한이 없습니다." : "영상을 불러오지 못했습니다.", true);
  }
});
