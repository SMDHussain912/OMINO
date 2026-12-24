"use client";

import {
  Bike,
  Camera,
  MapPin,
  MessageCircle,
  Mic,
  Package,
  Phone,
  Pill,
  Radar,
  ShoppingCart,
  Square,
  Utensils,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CustomRequest, CustomRequestMessage, NearbyRiderMatch } from "@omino/shared";
import { CartDrawer } from "@/components/CartDrawer";
import { MobileBottomBar } from "@/components/MobileBottomBar";
import { useOmino } from "@/components/OminoProvider";
import { OrdersModal } from "@/components/OrdersModal";
import { PincodeModal } from "@/components/PincodeModal";
import { WebHeader } from "@/components/WebHeader";
import { api, storage } from "@/lib/api";
import { notifyBrowser, playChime, requestNotificationPermission } from "@/lib/sound";

const QUICK_PROMPTS = [
  { icon: Pill, text: "Bring Paracetamol 500mg + ORS from nearest medical store" },
  { icon: Utensils, text: "Pick up hot Veg Dum Biryani & cold coffee" },
  { icon: Package, text: "Urgent document / keys pickup nearby" },
  { icon: ShoppingCart, text: "Custom handwritten grocery & fruits list" },
];

function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.onerror = () => reject(new Error("Could not process image"));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

export default function RequestAnythingPage() {
  const { pincode, addresses, user } = useOmino();
  const [description, setDescription] = useState("");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [addressLine, setAddressLine] = useState(addresses[0]?.line1 ?? "");
  const [contactPhone, setContactPhone] = useState(user?.phone ?? "");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [matchedRiders, setMatchedRiders] = useState<NearbyRiderMatch[]>([]);
  const [requests, setRequests] = useState<CustomRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [chatRequest, setChatRequest] = useState<CustomRequest | null>(null);
  const [chatMessages, setChatMessages] = useState<CustomRequestMessage[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const [chatMediaSending, setChatMediaSending] = useState(false);
  const [chatRecording, setChatRecording] = useState(false);
  const chatRecorderRef = useRef<MediaRecorder | null>(null);
  const chatRecordingStartedAtRef = useRef(0);
  const chatPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [chatMediaUrls, setChatMediaUrls] = useState<Record<string, string>>({});
  const chatMediaUrlsRef = useRef<Record<string, string>>({});
  const [unreadByRequest, setUnreadByRequest] = useState<Record<string, number>>({});
  const seenMessageIdsRef = useRef<Record<string, string>>({});
  const unreadPollInFlightRef = useRef(false);
  const chatPollInFlightRef = useRef<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const lastChatMessageIdRef = useRef<string | null>(null);

  const applyChatMessages = (messages: CustomRequestMessage[]) => {
    const latest = messages[messages.length - 1];
    if (lastChatMessageIdRef.current && latest && latest.id !== lastChatMessageIdRef.current && latest.senderRole === "rider") {
      setSuccessMsg("New message from your rider");
    }
    if (latest) lastChatMessageIdRef.current = latest.id;
    setChatMessages(messages);
  };

  const openChat = (request: CustomRequest) => {
    void requestNotificationPermission();
    setChatMessages([]);
    lastChatMessageIdRef.current = null;
    setUnreadByRequest((current) => ({ ...current, [request.id]: 0 }));
    setChatDraft("");
    setChatRequest(request);
  };

  const closeChat = () => {
    setChatRequest(null);
    setChatMessages([]);
    lastChatMessageIdRef.current = null;
    setChatDraft("");
  };

  const [pincodeOpen, setPincodeOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);

  const loadRequests = useCallback(async () => {
    try {
      const res = await api.customRequests();
      setRequests(res.requests);
      setChatRequest((current) => {
        if (!current) return null;
        return res.requests.find((request) => request.id === current.id && request.status === "accepted") ?? null;
      });
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadRequests();
    const timer = setInterval(() => void loadRequests(), 8000);
    return () => clearInterval(timer);
  }, [loadRequests]);

  useEffect(() => {
    let cancelled = false;
    const pollUnread = async () => {
      if (unreadPollInFlightRef.current) return;
      unreadPollInFlightRef.current = true;
      try {
        const activeRequests = requests.filter((request) => request.status === "accepted");
        await Promise.all(activeRequests.map(async (request) => {
          try {
            const result = await api.customRequestMessages(request.id);
            if (cancelled) return;
            const latest = result.messages[result.messages.length - 1];
            if (!latest) return;
            const previousId = seenMessageIdsRef.current[request.id];
            seenMessageIdsRef.current[request.id] = latest.id;
            const previousIndex = previousId
              ? result.messages.findIndex((message) => message.id === previousId)
              : -1;
            const newRiderMessages = previousId && previousIndex >= 0
              ? result.messages.slice(previousIndex + 1).filter((message) => message.senderRole === "rider")
              : [];
            const unreadCount = result.messages.filter(
              (message) => message.senderRole === "rider" && message.readAt === null,
            ).length;
            setUnreadByRequest((current) => ({
              ...current,
              [request.id]: chatRequest?.id === request.id ? 0 : unreadCount,
            }));
            if (newRiderMessages.length > 0 && chatRequest?.id !== request.id) {
              const newestMessage = newRiderMessages[newRiderMessages.length - 1];
              playChime("alert");
              notifyBrowser("New message from your OMINO rider", newestMessage.message.slice(0, 120));
              setSuccessMsg("New message from your rider");
            }
          } catch {
            // Retry on the next unread check.
          }
        }));
      } finally {
        unreadPollInFlightRef.current = false;
      }
    };
    void pollUnread();
    const timer = setInterval(() => void pollUnread(), 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [requests, chatRequest]);

  useEffect(() => {
    if (!chatRequest) return;
    let cancelled = false;
    const missingMedia = chatMessages.filter((message) => message.mediaUrl && !chatMediaUrlsRef.current[message.id]);
    void Promise.all(missingMedia.map(async (message) => {
      try {
        const token = storage.getToken();
        if (!token) return null;
        const response = await fetch(`/api/requests/${message.requestId}/messages/${message.id}/media`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) throw new Error("Media unavailable");
        const objectUrl = URL.createObjectURL(await response.blob());
        if (cancelled) { URL.revokeObjectURL(objectUrl); return null; }
        chatMediaUrlsRef.current[message.id] = objectUrl;
        return [message.id, objectUrl] as const;
      } catch { return null; }
    })).then((loaded) => {
      if (cancelled) return;
      const entries = loaded.filter((item): item is readonly [string, string] => item !== null);
      if (entries.length) setChatMediaUrls((current) => ({ ...current, ...Object.fromEntries(entries) }));
    });
    return () => { cancelled = true; };
  }, [chatRequest, chatMessages]);

  useEffect(() => () => {
    Object.values(chatMediaUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
    chatMediaUrlsRef.current = {};
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  useEffect(() => {
    if (!chatRequest) return;
    let cancelled = false;
    const loadMessages = async () => {
      if (chatPollInFlightRef.current === chatRequest.id) return;
      chatPollInFlightRef.current = chatRequest.id;
      try {
        const result = await api.customRequestMessages(chatRequest.id);
        if (cancelled) return;
        await api.markCustomRequestMessagesRead(chatRequest.id);
        if (!cancelled) applyChatMessages(result.messages);
      } catch {
        // Keep the last messages visible if a temporary refresh fails.
      } finally {
        if (chatPollInFlightRef.current === chatRequest.id) chatPollInFlightRef.current = null;
      }
    };
    void loadMessages();
    const timer = setInterval(() => void loadMessages(), 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [chatRequest]);

  async function sendChatMessage(e: React.FormEvent) {
    e.preventDefault();
    const message = chatDraft.trim();
    if (!chatRequest || !message || chatSending) return;
    setChatSending(true);
    setError(null);
    try {
      await api.sendCustomRequestMessage(chatRequest.id, message);
      setChatDraft("");
      const result = await api.customRequestMessages(chatRequest.id);
      applyChatMessages(result.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send message");
    } finally {
      setChatSending(false);
    }
  }

  async function sendChatMedia(file: Blob, filename: string, durationSeconds = 0) {
    if (!chatRequest || chatMediaSending) return;
    setChatMediaSending(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file, filename);
      if (durationSeconds > 0) form.append("durationSeconds", String(durationSeconds));
      await api.sendCustomRequestMedia(chatRequest.id, form);
      const result = await api.customRequestMessages(chatRequest.id);
      applyChatMessages(result.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload chat attachment");
    } finally {
      setChatMediaSending(false);
    }
  }

  async function toggleChatRecording() {
    if (chatRecording) {
      chatRecorderRef.current?.stop();
      setChatRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Voice recording is not supported by this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: BlobPart[] = [];
      chatRecordingStartedAtRef.current = Date.now();
      recorder.ondataavailable = (event) => { if (event.data.size > 0) chunks.push(event.data); };
      recorder.onerror = () => setError("Voice recording failed. Try again.");
      recorder.onstop = () => {
        const duration = Math.min(120, Math.max(1, Math.round((Date.now() - chatRecordingStartedAtRef.current) / 1000)));
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        stream.getTracks().forEach((track) => track.stop());
        chatRecorderRef.current = null;
        if (blob.size) void sendChatMedia(blob, "voice-message.webm", duration);
      };
      chatRecorderRef.current = recorder;
      recorder.start();
      setChatRecording(true);
    } catch {
      setError("Microphone permission is required to record a voice message.");
    }
  }

  useEffect(() => {
    if (addresses[0]?.line1 && !addressLine) setAddressLine(addresses[0].line1);
  }, [addresses, addressLine]);

  useEffect(() => {
    if (user?.phone && !contactPhone) setContactPhone(user.phone);
  }, [user, contactPhone]);

  async function handleImagePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      setImageDataUrl(await compressImage(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load image");
    }
  }

  function detectGps() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => undefined,
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (description.trim().length < 3) {
      setError("Please describe what you need (at least 3 characters).");
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setScanning(true);
    try {
      const [res] = await Promise.all([
        api.createCustomRequest({
          description: description.trim(), imageDataUrl, pincode,
          addressLine: addressLine.trim() || undefined,
          contactPhone: contactPhone.trim() || undefined,
          lat: coords?.lat, lng: coords?.lng,
        }),
        new Promise((r) => setTimeout(r, 900)),
      ]);
      setMatchedRiders(res.nearbyRiders);
      setRequests((prev) => [res.request, ...prev]);
      setDescription("");
      setImageDataUrl(null);
      setSuccessMsg(`Scanned & sent to ${res.nearbyRiders.length} nearby OMINO delivery partners in ${pincode}!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send custom request");
    } finally {
      setScanning(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F8FA] pb-24 text-[#14181F]">
      <WebHeader onOpenPincode={() => setPincodeOpen(true)} onOpenCart={() => setCartOpen(true)} onOpenOrders={() => setOrdersOpen(true)} />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        <section className="rounded-2xl bg-gradient-to-r from-[#0C831F] via-[#139427] to-[#23A838] p-6 text-white shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-block rounded-full bg-[#F8CB46] px-3 py-0.5 text-[11px] font-black uppercase tracking-wider text-[#14181F]"><Zap aria-hidden className="inline-block align-middle" size="1.1em" /> ONE CLICK · MANY SOLUTIONS</span>
              <h1 className="mt-2 text-2xl font-black sm:text-3xl">Custom Request</h1>
              <p className="mt-1 text-sm text-white/90">Type what you need or upload a photo/prescription — OMINO scans nearby delivery boys in <strong>{pincode}</strong> and sends your request instantly.</p>
            </div>
            <a href="tel:+918045680100" className="rounded-xl bg-[#F8CB46] px-4 py-2.5 text-xs font-black text-[#14181F] shadow-sm hover:brightness-95"><Phone aria-hidden className="inline-block align-middle" size="1.1em" /> Or Call 1-Click Desk</a>
          </div>
        </section>
        <div className="grid gap-6 lg:grid-cols-5">
          <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-[#E7ECF0] bg-white p-5 shadow-xs lg:col-span-3">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-[#525C6A]">What do you need delivered?</label>
              <textarea required rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Pick up Dolo 650 + thermometer from Apollo Pharmacy, or bring hot biryani & charger cable..." className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm focus:border-[#0C831F] focus:outline-none" />
              <div className="mt-2 flex flex-wrap gap-1.5">{QUICK_PROMPTS.map(({ icon: PromptIcon, text: q }) => <button key={q} type="button" onClick={() => setDescription(q)} className="rounded-full border border-zinc-200 bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#525C6A] hover:border-[#0C831F] hover:text-[#0C831F]"><PromptIcon className="mr-1 inline" size={13} />{q}</button>)}</div>
            </div>
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-[#525C6A]">Attach Photo / Prescription / List (Optional)</label>
              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                <label className="cursor-pointer rounded-xl border border-dashed border-[#0C831F] bg-[#ECFDF3] px-4 py-2.5 text-xs font-extrabold text-[#0C831F] hover:bg-[#ddf7e8]"><Camera aria-hidden className="inline-block align-middle" size="1.1em" /> {imageDataUrl ? "Change Image" : "Upload Image"}<input type="file" accept="image/*" onChange={handleImagePick} className="hidden" /></label>
                {imageDataUrl && <div className="relative"><img src={imageDataUrl} alt="Attached request" className="h-16 w-16 rounded-xl border border-zinc-200 object-cover" /><button type="button" onClick={() => setImageDataUrl(null)} className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white">✕</button></div>}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className="block text-xs font-bold text-[#525C6A]">Delivery Address / Landmark</label><input value={addressLine} onChange={(e) => setAddressLine(e.target.value)} placeholder="Flat / Street / Landmark" className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs focus:border-[#0C831F] focus:outline-none" /></div>
              <div><label className="block text-xs font-bold text-[#525C6A]">Phone for Rider Call</label><input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="+91 98XXXXXXXX" className="mt-1 w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs focus:border-[#0C831F] focus:outline-none" /></div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] px-3 py-2 text-xs"><span><MapPin aria-hidden className="inline-block align-middle" size="1.1em" /> Scanning radius around <strong>{pincode}</strong>{coords ? ` (GPS ${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)})` : ""}</span><button type="button" onClick={detectGps} className="font-extrabold text-[#0C831F] hover:underline">Use Exact GPS</button></div>
            {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">{error}</div>}
            {successMsg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">✓ {successMsg}</div>}
            <button type="submit" disabled={scanning} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0C831F] py-3 text-sm font-extrabold text-white shadow-sm hover:bg-[#096B19] disabled:opacity-60"><Radar aria-hidden className="inline-block align-middle" size="1.1em" /> {scanning ? "Scanning Nearby Delivery Boys..." : "Scan Nearby Riders & Send Request"}</button>
          </form>
          <section className="space-y-4 lg:col-span-2">
            <div className="rounded-2xl border border-[#E7ECF0] bg-white p-4 shadow-xs"><div className="flex items-center justify-between"><h2 className="text-sm font-extrabold text-[#14181F]">Nearby OMINO Riders</h2><span className="flex items-center gap-1.5 text-[11px] font-bold text-[#0C831F]"><span className="h-2 w-2 animate-ping rounded-full bg-[#0C831F]" />Live Radar</span></div>
              {scanning ? <div className="mt-4 space-y-2 py-6 text-center"><div className="mx-auto h-12 w-12 animate-ping rounded-full bg-[#0C831F]/25" /><p className="text-xs font-bold text-[#0C831F]">Scanning EV riders near {pincode}...</p></div> : matchedRiders.length === 0 ? <p className="mt-2 text-xs text-[#525C6A]">Submit a request to scan active delivery boys near <strong>{pincode}</strong> and broadcast your task to them.</p> : <div className="mt-3 space-y-2">{matchedRiders.map((r) => <div key={r.phone} className="flex items-center justify-between rounded-xl border border-[#BCEAD0] bg-[#F1FBF3] px-3 py-2 text-xs"><div><div className="font-extrabold text-[#14181F]"><Bike aria-hidden className="inline-block align-middle" size="1.1em" /> {r.name}</div><div className="text-[11px] text-[#525C6A]">{r.vehicle}</div></div><div className="text-right"><div className="font-black text-[#0C831F]">{r.distanceKm} km</div><div className="text-[10px] font-bold text-[#525C6A]">~{r.etaMinutes} min away</div></div></div>)}</div>}
            </div>
            <div className="rounded-2xl border border-[#E7ECF0] bg-white p-4 shadow-xs"><h2 className="text-sm font-extrabold text-[#14181F]">Your Custom Requests ({requests.length})</h2>
              {requests.length === 0 ? <p className="mt-2 text-xs text-[#525C6A]">No requests yet. Create one on the left!</p> : <div className="mt-3 max-h-80 space-y-2.5 overflow-y-auto">{requests.map((req) => <div key={req.id} className="space-y-1.5 rounded-xl border border-zinc-200 bg-[#F8FAFC] p-3 text-xs"><div className="flex items-center justify-between gap-2"><span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${req.status === "completed" ? "bg-emerald-100 text-emerald-700" : req.status === "accepted" ? "bg-amber-100 text-amber-800" : "bg-sky-100 text-sky-800"}`}>{req.status}</span><span className="text-[10px] text-[#525C6A]">{req.nearbyRidersCount} riders notified</span></div><p className="font-semibold text-[#14181F]">{req.description}</p>{req.imageDataUrl && <img src={req.imageDataUrl} alt="Request attachment" className="h-20 w-20 rounded-lg border border-zinc-200 object-cover" />}{req.assignedRiderName && <div className="text-[11px] font-bold text-[#0C831F]"><Bike aria-hidden className="inline-block align-middle" size="1.1em" /> Accepted by {req.assignedRiderName} ({req.assignedRiderPhone})</div>}{req.status === "accepted" && user && <button type="button" onClick={() => openChat(req)} className="mt-1 rounded-lg bg-[#6554D9] px-3 py-2 text-[11px] font-extrabold text-white"><MessageCircle aria-hidden className="inline-block align-middle" size="1.1em" /> Chat with {req.assignedRiderName ?? "Rider"}{(unreadByRequest[req.id] ?? 0) > 0 ? ` · ${unreadByRequest[req.id]} new` : ""}</button>}</div>)}</div>}
            </div>
          </section>
        </div>
      </main>
      {chatRequest && <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"><section className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"><header className="flex items-center justify-between border-b border-[#E8E5F2] p-4"><div><h2 className="font-extrabold text-[#19172B]">Chat with {chatRequest.assignedRiderName ?? "your rider"}</h2><p className="text-[11px] text-[#706D83]">Custom request · {chatRequest.id.slice(0,8)}</p></div><button type="button" onClick={closeChat} className="rounded-lg px-3 py-2 text-sm font-bold text-[#706D83]">✕</button></header>
          <div className="min-h-64 flex-1 space-y-2 overflow-y-auto bg-[#F7F6FC] p-4">{chatMessages.length === 0 ? <p className="py-10 text-center text-xs text-[#706D83]">Start the conversation with your rider.</p> : chatMessages.map((msg) => <div key={msg.id} className={msg.senderRole === "customer" ? "ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-[#6554D9] p-3 text-white" : "mr-auto max-w-[85%] rounded-2xl rounded-bl-sm border border-[#E8E5F2] bg-white p-3 text-[#19172B]"}>{msg.mediaType === "image" && chatMediaUrls[msg.id] ? <a href={chatMediaUrls[msg.id]} target="_blank" rel="noreferrer"><img src={chatMediaUrls[msg.id]} alt="Chat attachment" className="mb-2 max-h-64 max-w-full rounded-xl object-contain" /></a> : null}{msg.mediaType === "audio" && chatMediaUrls[msg.id] ? <audio controls preload="metadata" src={chatMediaUrls[msg.id]} className="mb-2 max-w-full" /> : null}{msg.message ? <p className="whitespace-pre-wrap text-sm">{msg.message}</p> : null}<p className="mt-1 text-right text-[9px] opacity-70">{new Date(msg.createdAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}{msg.senderRole === "customer" ? <span className="ml-2">{msg.readAt ? "✓✓ Read" : "✓ Sent"}</span> : null}</p></div>)}<div ref={chatEndRef} /></div>
          <form onSubmit={sendChatMessage} className="flex items-center gap-2 border-t border-[#E8E5F2] p-3"><input value={chatDraft} onChange={(e) => setChatDraft(e.target.value)} maxLength={2000} placeholder="Message your rider…" className="min-w-0 flex-1 rounded-xl border border-[#E8E5F2] px-3 py-2 text-sm outline-none focus:border-[#6554D9]" /><button type="button" onClick={() => chatPhotoInputRef.current?.click()} disabled={chatMediaSending || chatRecording} aria-label="Attach photo" className="rounded-xl border border-[#E8E5F2] px-3 py-2 text-lg disabled:opacity-50"><Camera aria-hidden className="inline-block align-middle" size="1.1em" /></button><button type="button" onClick={() => void toggleChatRecording()} disabled={chatMediaSending} aria-label={chatRecording ? "Stop recording" : "Record voice message"} className={`rounded-xl px-3 py-2 text-lg disabled:opacity-50 ${chatRecording ? "bg-red-100 text-red-700" : "border border-[#E8E5F2]"}`}>{chatRecording ? <Square aria-hidden className="inline-block align-middle" size="1.1em" /> : <Mic aria-hidden className="inline-block align-middle" size="1.1em" />}</button><button disabled={!chatDraft.trim() || chatSending || chatMediaSending || chatRecording} className="rounded-xl bg-[#6554D9] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50">{chatSending ? "Sending…" : "Send"}</button><input ref={chatPhotoInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void sendChatMedia(file, file.name); event.currentTarget.value = ""; }} /></form>
          {(chatRecording || chatMediaSending) && <p className="border-t border-[#E8E5F2] px-4 pb-3 text-[11px] font-semibold text-[#6554D9]">{chatRecording ? "● Recording… tap stop to send" : "Uploading attachment…"}</p>}
        </section></div>}
      <MobileBottomBar onOpenCart={() => setCartOpen(true)} />
      <PincodeModal open={pincodeOpen} onClose={() => setPincodeOpen(false)} />
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} onOrderPlaced={() => setOrdersOpen(true)} />
      <OrdersModal open={ordersOpen} onClose={() => setOrdersOpen(false)} onReorder={() => { setOrdersOpen(false); setCartOpen(true); }} />
    </div>
  );
}
