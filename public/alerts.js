self.addEventListener("push",event=>{
event.waitUntil(self.registration.showNotification("SyncTrip",{body:"New activity in a shared trip",tag:"synctrip",icon:"/icons/icon-192.png"}))
})
self.addEventListener("notificationclick",event=>{
event.notification.close()
event.waitUntil(self.clients.openWindow("/dashboard"))
})
