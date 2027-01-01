/* Rec TV frontend. Set API_BASE after deploying your backend.
   No PIN, uploaded video, queue or chat data is stored in browser storage. */
const API_BASE = "https://rectvservers.nico72113gamer.workers.dev";
const API = {
  state: "/api/rec-tv/state",
  adminLogin: "/api/rec-tv/admin/login",
  upload: "/api/rec-tv/admin/videos",
  queue: "/api/rec-tv/admin/queue",
  chat: "/api/rec-tv/chat"
};
const $ = (id) => document.getElementById(id);
const player = $("player");
let queue = [];
let currentIndex = 0;
let adminToken = null;
let chatName = null;
let lastChatId = 0;
let chatPollInFlight = false;
let pollTimer = null;
let chatTimer = null;
let toastTimer = null;

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (adminToken) headers.set("Authorization", "Bearer " + adminToken);
  if (!(options.body instanceof FormData) && options.body) headers.set("Content-Type", "application/json");
  const response = await fetch(API_BASE + path, {...options, headers});
  if (!response.ok) {
    let message = "Server request failed (" + response.status + ")";
    try { const data = await response.json(); if (data.error) message = data.error; } catch {}
    throw new Error(message);
  }
  if (response.status === 204) return null;
  return response.json();
}
function notify(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), 2600);
}
function safeText(value) { return String(value ?? ""); }
function renderQueue() {
  $("queue-count").textContent = queue.length + (queue.length === 1 ? " video" : " videos");
  const publicList = $("public-queue");
  publicList.replaceChildren();
  if (!queue.length) publicList.innerHTML = '<li class="empty-row">The channel queue is empty.</li>';
  queue.forEach((video, index) => {
    const li = document.createElement("li");
    const number = document.createElement("span"); number.className = "queue-number"; number.textContent = String(index + 1).padStart(2,"0");
    const name = document.createElement("span"); name.className = "queue-name"; name.textContent = video.title || video.filename || "Untitled video";
    const tag = document.createElement("span"); tag.className = "queue-tag"; tag.textContent = index === currentIndex ? "PLAYING" : "IN QUEUE";
    li.append(number,name,tag); publicList.append(li);
  });
  renderAdminQueue();
}
function renderAdminQueue() {
  const list = $("admin-queue"); list.replaceChildren();
  if (!queue.length) { list.innerHTML = '<li class="empty-row">No videos uploaded yet.</li>'; return; }
  queue.forEach((video,index) => {
    const li = document.createElement("li");
    const name = document.createElement("span"); name.className = "queue-name"; name.textContent = video.title || video.filename || "Untitled video";
    const actions = document.createElement("span"); actions.className = "queue-actions";
    [["↑","Move up",()=>moveVideo(index,-1)],["↓","Move down",()=>moveVideo(index,1)]].forEach(([label,aria,fn])=>{const b=document.createElement("button");b.textContent=label;b.title=aria;b.disabled=(label==="↑"&&index===0)||(label==="↓"&&index===queue.length-1);b.addEventListener("click",fn);actions.append(b);});
    const del=document.createElement("button");del.className="delete-button";del.textContent="Delete";del.addEventListener("click",()=>deleteVideo(video.id));actions.append(del);
    li.append(name,actions);list.append(li);
  });
}
async function moveVideo(index,delta) {
  const target=index+delta;if(target<0||target>=queue.length)return;
  [queue[index],queue[target]]=[queue[target],queue[index]];renderQueue();
  try { await request(API.queue,{method:"PUT",body:JSON.stringify({videoIds:queue.map(v=>v.id)})}); }
  catch(e){notify(e.message);await loadState();}
}
async function deleteVideo(id) {
  if(!confirm("Delete this video from Rec TV?"))return;
  try { await request(API.upload+"/"+encodeURIComponent(id),{method:"DELETE"});notify("Video deleted.");await loadState(); }
  catch(e){notify(e.message);}
}
function playCurrent() {
  if(!queue.length){player.pause();player.removeAttribute("src");player.load();$("player-empty").hidden=false;$("now-title").textContent="Waiting for the channel";$("now-subtitle").textContent="Add videos in the admin panel to start playing.";return;}
  currentIndex=((currentIndex%queue.length)+queue.length)%queue.length;
  const video=queue[currentIndex];$("player-empty").hidden=true;
  $("now-title").textContent=video.title||video.filename||"Rec TV";
  $("now-subtitle").textContent="Playing on Rec TV";
  if(video.playbackUrl && player.src!==new URL(video.playbackUrl,location.href).href){player.src=video.playbackUrl;player.play().catch(()=>{});}
  renderQueue();
}
player.addEventListener("ended",()=>{if(queue.length){currentIndex=(currentIndex+1)%queue.length;playCurrent();}});
async function loadState() {
  try {
    const state=await request(API.state);
    const incoming=Array.isArray(state.queue)?state.queue:[];
    const currentId=queue[currentIndex]?.id;
    queue=incoming;
    const found=queue.findIndex(v=>v.id===currentId);
    currentIndex=found>=0?found:Math.min(currentIndex,Math.max(queue.length-1,0));
    $("viewer-count").textContent=state.viewerCount??"—";
    renderQueue();
    if(state.currentVideoId){const serverIndex=queue.findIndex(v=>v.id===state.currentVideoId);if(serverIndex>=0)currentIndex=serverIndex;}
    if(queue.length) {
      const desired=queue[currentIndex];
      if(!player.src || player.ended || !player.currentSrc || !player.src.endsWith("/media/"+encodeURIComponent(desired.id))) playCurrent();
    } else playCurrent();
  } catch(e) {
    $("chat-note").textContent="Waiting for the Rec TV server connection.";
  }
}
function addChatMessage(message) {
  const empty=$("chat-messages").querySelector(".chat-empty");if(empty)empty.remove();
  const row=document.createElement("div");row.className="chat-message";
  const name=document.createElement("strong");name.textContent=message.name||"Guest";
  const body=document.createElement("span");body.textContent=message.text||"";
  row.append(name,body);$("chat-messages").append(row);$("chat-messages").scrollTop=$("chat-messages").scrollHeight;
}
async function pollChat() {
  if (chatPollInFlight) return;
  chatPollInFlight = true;
  try {
    const data = await request(API.chat + "?after=" + encodeURIComponent(lastChatId));
    const messages = Array.isArray(data.messages) ? data.messages : [];
    messages.forEach(message => {
      addChatMessage(message);
      const messageId = Number(message.id);
      if (Number.isFinite(messageId)) lastChatId = Math.max(lastChatId, messageId);
    });
    $("chat-note").textContent = "Be kind and respectful in chat.";
    $("chat-status").lastChild.textContent = " Connected";
    $("chat-username").disabled = false;
    $("chat-input").disabled = false;
    $("chat-send").disabled = false;
  } catch (error) {
    $("chat-status").lastChild.textContent = " Disconnected";
    $("chat-note").textContent = "Chat could not connect: " + (error.message || "Check the Rec TV server.");
    $("chat-username").disabled = true;
    $("chat-input").disabled = true;
    $("chat-send").disabled = true;
  } finally {
    chatPollInFlight = false;
  }
}
$("chat-form").addEventListener("submit",async event=>{
  event.preventDefault();
  const input=$("chat-input");
  const nameInput=$("chat-username");
  const text=input.value.trim();
  const name=nameInput.value.trim();
  if(!name){notify("Enter your username before chatting.");nameInput.focus();return;}
  if(!text){input.focus();return;}
  chatName=name.slice(0,32);
  try {
    await request(API.chat,{method:"POST",body:JSON.stringify({name:chatName,text})});
    input.value="";
    await pollChat();
  } catch(e){notify(e.message);}
});
$("admin-open").addEventListener("click",()=>{$("admin-dialog").showModal();$("admin-pin").focus();});
$("admin-dialog").querySelector("[data-close]").addEventListener("click",()=>$("admin-dialog").close());
$("pin-form").addEventListener("submit",async event=>{
  event.preventDefault();$("pin-error").textContent="";
  try {
    const result=await request(API.adminLogin,{method:"POST",body:JSON.stringify({pin:$("admin-pin").value})});
    if(!result.token)throw new Error("Server did not return an admin session.");
    adminToken=result.token;$("pin-form").hidden=true;$("admin-panel").hidden=false;$("admin-pin").value="";await loadState();notify("Admin access granted.");
  } catch(e){$("pin-error").textContent=e.message;}
});
$("logout").addEventListener("click",()=>{adminToken=null;$("admin-panel").hidden=true;$("pin-form").hidden=false;notify("Admin panel locked.");});
$("upload-form").addEventListener("submit",async event=>{
  event.preventDefault();const files=$("video-files").files;if(!files.length){$("upload-message").textContent="Choose one or more video files first.";return;}
  const button=$("upload-form").querySelector("button");button.disabled=true;$("upload-message").textContent="Uploading…";
  try {
    for(const file of files){const form=new FormData();form.append("video",file,file.name);await request(API.upload,{method:"POST",body:form});}
    $("video-files").value="";$("upload-message").textContent="Upload complete.";await loadState();
  } catch(e){$("upload-message").textContent=e.message;}
  finally{button.disabled=false;}
});
$("save-queue").addEventListener("click",async()=>{
  try{await request(API.queue,{method:"PUT",body:JSON.stringify({videoIds:queue.map(v=>v.id)})});notify("Queue saved to server.");}
  catch(e){notify(e.message);}
});
async function start() {
  await loadState();
  await pollChat();
  pollTimer = setInterval(loadState, 10000);
  chatTimer = setInterval(pollChat, 3000);
}
start();