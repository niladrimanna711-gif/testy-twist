# Testy Twist — Online Food Ordering Website

Trading Academy project-এর মতোই architecture — JSON file দিয়ে local test (Termux), MongoDB + Cloudinary যোগ করলে Render-এ permanent storage।

## যা যা তৈরি হয়েছে

- ✅ Customer-facing site — menu browsing (category + search), cart, checkout
- ✅ Order types: Delivery / Pickup
- ✅ Payment: Cash on Delivery + PhonePe (manual UPI — customer pays via PhonePe app to your UPI ID, admin marks payment received)
- ✅ Optional customer accounts (email/password) — guest checkout also works, no forced login
- ✅ Admin panel — Orders (live status update), Menu Items (photo/price/availability), Categories, Settings (delivery charge, minimum order, UPI ID, hours)
- ✅ PWA — installable as an app
- ⚠️ Real-time automated PhonePe gateway (instant payment confirmation) needs PhonePe Business API credentials — not set up yet, can be added later once you have a PhonePe Business account

## Termux-এ চালানোর নিয়ম

```bash
cd ~/testy-twist
npm install
node server.js
```

Browser-এ:
- Public site: `http://127.0.0.1:3000`
- Admin panel: `http://127.0.0.1:3000/admin`

**Default admin login:** username `admin`, password `admin123` — প্রথমেই Settings থেকে পাল্টে নাও।

## ব্যবহারের নিয়ম

1. Admin panel-এ login করো
2. **Categories** থেকে category বানাও (Starters, Main Course ইত্যাদি — default কয়েকটা আগে থেকেই আছে)
3. **Menu Items** থেকে dish যোগ করো — নাম, দাম, ছবি, category বেছে দাও
4. **Settings**-এ গিয়ে restaurant-এর নাম, delivery charge, minimum order, UPI ID, খোলার সময় বসাও
5. Customer order দিলে **Orders** ট্যাবে দেখা যাবে — status dropdown দিয়ে আপডেট করো (Pending → Confirmed → Preparing → Out for Delivery → Delivered)

## Permanent Storage (MongoDB + Cloudinary) — Render-এ deploy করার সময়

Trading Academy-তে যেভাবে করেছিলাম ঠিক সেভাবেই — GitHub → Render deploy → Environment Variables-এ এই ৪টা বসাও:

| Key | Value |
|---|---|
| `MONGODB_URI` | তোমার MongoDB connection string |
| `CLOUDINARY_CLOUD_NAME` | তোমার Cloud Name |
| `CLOUDINARY_API_KEY` | তোমার API Key |
| `CLOUDINARY_API_SECRET` | তোমার API Secret |

তোমার আগের MongoDB Atlas / Cloudinary account থাকলে সেগুলোই আবার ব্যবহার করা যাবে (নতুন account লাগবে না) — শুধু নতুন database name ব্যবহার হবে (`testy_twist`), তাই আগের Trading Academy data-র সাথে মিশবে না।

## পরবর্তী ধাপ

- **Real-time PhonePe payment**: PhonePe Business account বানিয়ে API credentials নিলে automatic payment confirmation যোগ করা যাবে
- **Delivery tracking / rider assignment**: পরে যোগ করা যায়
- **SMS/WhatsApp order notification**: paid SMS gateway লাগবে
- **Online hosting keep-alive**: Render free plan-এ server ঘুমিয়ে না পড়তে cron-job.org দিয়ে ping সেট করা যায়
