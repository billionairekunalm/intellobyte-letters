// Receives screenshots shared from GPay, PhonePe or the gallery, keeps them on this phone, then opens the expense form.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "POST" || new URL(e.request.url).pathname !== "/share") return;
  e.respondWith((async () => {
    const files = (await e.request.formData()).getAll("receipt");
    const box = await caches.open("shared-receipts");
    for (const [i, f] of files.entries())
      if (f instanceof File && f.size) await box.put(`/shared/${Date.now()}-${i}`, new Response(f, { headers: { "content-type": f.type } }));
    return Response.redirect("/?tab=expenses", 303);
  })());
});
