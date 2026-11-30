# ClipForge — App Store Connect Metadata

> **Stale copy, do not paste into App Store Connect as is (checked 2026-11-30).**
> Numbers that were not measured (clip counts, language counts, render times) and the
> $12.99 retention offer were removed on 2026-11-30. Feature claims below still describe
> features that are no longer in the app and must be deleted before any submission:
> AI Face Swap and AI Avatar (removed in 1.0.2, see `docs/review-notes-1.0.2.md`), the iPad
> layout (`TARGETED_DEVICE_FAMILY: "1"`, iPhone only), and the Apple Watch app (not embedded
> in the iPhone app, see `ios/project.yml`). Prices: the app sells Plus weekly and yearly
> (`ios/ClipForge/Views/PlansView.swift`); read live prices from App Store Connect.

## App Information

- **Name**: ClipForge — AI Viral Clips
- **Subtitle** (30 char): `AI Viral Clip Studio`
- **Primary Category**: Photo & Video
- **Secondary Category**: Entertainment
- **Content Rights**: Does Not Use Third-Party Content
- **Age Rating**: 4+

## Privacy URLs

- **Privacy Policy URL**: `https://clipforge.bulsulabs.com/legal/privacy`
- **User Privacy Choices URL**: (optional, leave blank)

## Version 2.0

### "What's New in This Version" (4000 char max — release notes shown to customers)
```
The big one. ClipForge 2.0 is a creator studio now — not just a clip generator.

NEW
• Voice clones (Plus) — record a voice sample once, then narrate every AI Avatar in your own voice
• Apple Watch app — streak + render queue on your wrist, complications for every face
• iPad layout — split-view sidebar designed for the bigger screen
• AI Avatar studio — pick a portrait, write a script, get a 9:16 talking head
• One-tap remix — re-cut any successful clip with new captions and a fresh hook
• Bulk Save + Bulk Publish — multi-select clips and ship them in one go
• Schedule publishing — queue posts for the slot your audience actually watches
• Publish history — see every TikTok / Reel / Short you've posted, retry failed ones
• Render queue — watch your clips render with live progress
• Streak counter + milestone confetti — daily habit, gamified
• Home-screen widget — today's hook + your render queue
• In-app notifications inbox — never miss a ready clip
• Stats with SwiftUI Charts — clips per day, top niche, save rate
• Studio favorites — star clips, filter to just the keepers
• Custom branded watermark (Plus) — your logo on every clip
• Universal Links — clipforge.bulsulabs.com/clips/<id> opens in the app
• Siri shortcuts — "What's my streak?" and "Open ClipForge"
• Referrals — invite a friend, both get 5 credits

IMPROVED
• Plus users now jump the render queue (priority lanes)
• Background refresh keeps the widget + inbox fresh while the app is closed
• Rich push notifications now include the clip thumbnail
• Reduce Motion + Dynamic Type respected across the app
• VoiceOver labels on every interactive surface
• GDPR data export — download everything in one tap
• Turkish + Spanish localization

PRIVACY & POLISH
• All Phase 5 → 8 work shipped with no telemetry beyond what you've already opted into
• Promo codes, attribution, and cost monitoring run server-side only
• Faster-whisper now runs locally on our own server — your audio never touches OpenAI

Email info@bulsulabs.com — we read every message personally.
— Berke, Bulsu Labs
```

### Promotional Text (170 char max — can be updated without a new build)
```
v2.0 is here: clone your voice, render AI avatars, ship from your Watch, schedule + bulk publish, and a brand-new iPad layout. Built for creators who ship every day.
```

### Description (4000 char max)
```
Turn long videos into short clips. ClipForge is the AI studio that finds the moments, cuts, captions, and brands them.

Paste a YouTube link or upload from your camera roll. Our AI scans the entire video, picks the highest-engagement moments, and turns them into ready-to-post vertical clips with viral-style captions baked in.

WHAT YOU GET

• Auto-cut from any YouTube, TikTok, or uploaded video
• AI face swap — save a face once, apply to any clip
• 7 caption styles built for the algorithm (Hormozi, MrBeast, Podcast, Iceberg, Minimal, and more)
• Caption translation into other languages
• Trending audio, hooks, and formats — refreshed daily at 6 AM
• One-tap publishing to TikTok, Instagram Reels, YouTube Shorts, and X

BUILT FOR CREATORS

• Vertical 9:16 by default — perfect for Reels, Shorts, TikTok
• Custom brand fonts and colors carried across every clip
• Project history so you can re-cut and re-render anytime
• Live Activity progress while clips render

PRIVACY FIRST

We never train models on your videos. Faces and clips are encrypted at rest with AES-256-GCM. You can delete your account in two taps and we wipe everything within 7 days.

FREE TO TRY

Your first clip set is free, no card needed. Upgrade to ClipForge Plus for unlimited renders, premium voices, and HD output. Buy credit packs if you only need an occasional clip.

QUESTIONS?

Email info@bulsulabs.com — we read every message personally.

Made by Bulsu Labs.
```

### Keywords (100 char max, comma-separated)
```
viral,clips,AI,shorts,reels,captions,faceswap,tiktok,youtube,trends,editor,video,subtitles,cut
```

### Support URL
```
https://clipforge.bulsulabs.com/support
```

### Marketing URL
```
https://clipforge.bulsulabs.com
```

### Copyright
```
© 2026 Bulsu Labs
```

## App Privacy — 8 Data Types

For each:
- **Tracking**: NO (we do not track across apps/sites)
- **Linked to user identity**: YES

| Data Type | Category | Purpose |
|---|---|---|
| Email Address | Contact Info | App Functionality |
| Photos or Videos | User Content | App Functionality |
| Other User Content | User Content | App Functionality |
| User ID | Identifiers | App Functionality |
| Purchase History | Purchases | App Functionality |
| Crash Data | Diagnostics | Analytics (App Diagnostics) |
| Performance Data | Diagnostics | Analytics (App Diagnostics) |
| Other Diagnostic Data | Diagnostics | Analytics (App Diagnostics) |

## App Review Information

- **Sign-in required**: YES
- **Demo Account**:
  - Username: `appreviewer@bulsulabs.com`
  - Password: `ClipForge2026!Reviewer`
- **Contact**:
  - First name: Berke
  - Last name: Bulsu
  - Email: info@bulsulabs.com
  - Phone: (use account-on-file)

### Review Notes
```
ClipForge converts long videos into viral short clips using AI.

REVIEW STEPS:
1. Sign in with appreviewer@bulsulabs.com / ClipForge2026!Reviewer (account is pre-seeded with Agency tier and 1,000 credits).
2. Tap the sample project on Home — it already has 8 rendered clips. Tap any clip to preview.
3. To test New Clip generation: tap "New Clip Set" and paste any public YouTube URL under 60 minutes (e.g. https://www.youtube.com/watch?v=jNQXAC9IVRw). Render takes ~30-60 s.
4. To test AI Face Swap: open any rendered clip → AI Face Swap → pick one of the pre-saved faces in the reviewer account.
5. Subscriptions and credit packs are configured in App Store Connect; the reviewer account has 1,000 unspent credits so no purchase is required to evaluate the full feature set.

PRIVACY NOTES:
- We never write to the user's camera roll without a tap on "Save to Photos".
- All uploaded faces are encrypted at rest (AES-256-GCM) and deleted on account deletion.
- We never train AI models on user content.

CONTACT FOR ANY QUESTIONS:
info@bulsulabs.com (24-hour weekday response)

Thanks for reviewing — happy to clarify anything.
— Berke, Bulsu Labs
```

## Build to Attach
- 2.0 (2), uploaded 2026-05-28

## Version Release
- Automatically release this version (after approval)

## v2.0 Reviewer Add-ons (append to the v1.0 review notes above)

The reviewer account is pre-seeded with all v2.0 features:
- Plus entitlement → Voice clones, custom branding, priority queue, scheduled publishing all unlocked
- A sample voice clone is pre-uploaded so the reviewer can pick it from
  AvatarStudio → Voice picker without recording
- The paired Apple Watch app (`com.bulsulabs.clipforge.watchkitapp`) is
  embedded; it activates once the iPhone app launches on a paired watch
- Universal Links: `https://clipforge.bulsulabs.com/clips/<any-uuid>`
  opens the clip player in the app (or the web fallback if the app
  isn't installed)
- Siri shortcuts: "What's my ClipForge streak?" — works after first
  launch
