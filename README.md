# Open Connect Backend API

Welcome to **Open Connect** — a modern social networking, event discovery, deals, and messaging platform built with Node.js, Express, MongoDB, and Socket.io.

---

## 🌟 Key Features

### 1. Ongoing & Upcoming Events
- **Ongoing Events (`GET /api/events/ongoing`)**: Events actively happening right now (`startDate <= now <= endDate`).
- **Upcoming Events (`GET /api/events/upcoming`)**: Future events sorted chronologically by start date.
- **Unified Ads & Events Feed (`GET /api/deals/feed` & `GET /api/deals/events`)**:
  - Seamlessly combines active deals/promos and ongoing/upcoming events.
  - Automatically tags items with badges (`LIVE NOW 🔴`, `UPCOMING 🚀`, `PROMO`).
  - Supports query parameter `includeEvents=true` on `GET /api/deals`.
- **Event Management**: Create, update, delete, search, filter by category (`workshop`, `meetup`, `conference`, `hackathon`, `cultural`, `party`, `webinar`), and RSVP toggle with capacity limit enforcement.

### 2. Social Photo Feed & Posts
- **Photo Uploading**: Cloud-optimized photo posting with image URL, caption, location, and hashtags.
- **Interactions**: Like / unlike posts with real-time counters.
- **Comments**: Add and delete comments with author authorization.
- **Safety & Moderation**: Report inappropriate posts with automatic archiving after report threshold.
- **Privacy & Isolation**: Mutual block filtering ensures blocked users never see each other's posts or profiles.

### 3. Open Authentication & Profiles
- **Open Access**: No restrictive university domain requirement — open to any valid email (Gmail, Outlook, Yahoo, custom domains, etc.).
- **Email Verification**: Secure 6-digit OTP verification with expiration checks.
- **Rich Profiles**: Photo uploads, bio, headline, occupation/profession, city, interests, and social media links.
- **Password Reset**: OTP-based forgot password and password reset flow.

### 4. Matching & Encrypted Messaging
- **Mutual Matching**: Like profiles, automatic match detection upon mutual interest.
- **Encrypted Chat**: AES-encrypted real-time text chat using Crypto-JS.
- **Temporary Image Messages**: Disappearing photos with 24-hour TTL expiration.
- **Socket.io**: Real-time message delivery, typing indicators, and presence tracking.

### 5. Admin & Analytics Dashboard
- Comprehensive platform statistics (`totalUsers`, `totalEvents`, `ongoingEvents`, `upcomingEvents`, `totalPosts`, `totalDeals`, `activeReports`).
- Moderation tools to review reports, dismiss reports, and suspend/unblock accounts.

---

## 📡 API Reference

### Authentication (`/api/auth`)
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/register` | Register new user & send OTP |
| `POST` | `/api/auth/verify-otp` | Verify OTP & receive JWT token |
| `POST` | `/api/auth/login` | Login with email & password |
| `POST` | `/api/auth/resend-otp` | Resend verification OTP |
| `POST` | `/api/auth/forgot-password` | Request password reset OTP |
| `POST` | `/api/auth/verify-forgot-otp` | Verify password reset OTP |
| `POST` | `/api/auth/reset-password` | Reset password |

### Events (`/api/events`)
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/events` | List events with filters (`status`, `category`, `search`, pagination) |
| `GET` | `/api/events/ongoing` | Get currently ongoing events (`startDate <= now <= endDate`) |
| `GET` | `/api/events/upcoming` | Get upcoming future events (`startDate > now`) |
| `GET` | `/api/events/my-events` | Get user's organized or attended events |
| `GET` | `/api/events/:id` | Get single event details |
| `POST` | `/api/events` | Create a new event |
| `PUT` | `/api/events/:id` | Update event (organizer or admin) |
| `DELETE` | `/api/events/:id` | Delete event (organizer or admin) |
| `POST` | `/api/events/:id/rsvp` | Toggle RSVP / attend event |

### Deals & Ads Feed (`/api/deals`)
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/deals` | Get active deals (pass `?includeEvents=true` to include events) |
| `GET` | `/api/deals/feed` | Unified feed combining deals and ongoing & upcoming events |
| `GET` | `/api/deals/events` | Deals and events formatted for banner / carousel section |
| `POST` | `/api/deals` | Create deal (admin only) |
| `PUT` | `/api/deals/:id` | Update deal (admin only) |
| `DELETE` | `/api/deals/:id` | Delete deal (admin only) |

### Photo Feed (`/api/feed`)
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/feed` | Global feed (with pagination & blocked user filtering) |
| `POST` | `/api/feed` | Create new photo post |
| `GET` | `/api/feed/user/:userId` | Get all posts by a specific user |
| `PUT` | `/api/feed/:postId/like` | Like or unlike a post |
| `POST` | `/api/feed/:postId/comment` | Add comment to post |
| `DELETE` | `/api/feed/:postId/comment/:commentId` | Delete comment |
| `POST` | `/api/feed/:postId/report` | Report inappropriate post |
| `DELETE` | `/api/feed/:postId` | Delete post (author or admin) |

### Profile & Matching (`/api/profile` & `/api/match`)
| Method | Endpoint | Description |
|---|---|---|
| `PUT` | `/api/profile/setup` | Initial profile setup |
| `GET` | `/api/profile/me` | Current user profile |
| `PUT` | `/api/profile/update` | Update profile information |
| `GET` | `/api/profile/browse` | Browse match candidates |
| `PUT` | `/api/profile/change-password` | Change account password |
| `DELETE` | `/api/profile/delete` | Delete account and all associated data |
| `POST` | `/api/match/like/:id` | Like profile & detect mutual match |
| `GET` | `/api/match/matches` | Get list of matched users |
| `DELETE` | `/api/match/unmatch/:id` | Unmatch user |

### Real-time Chat (`/api/chat`)
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/chat/send` | Send text or image message to matched user |
| `GET` | `/api/chat/conversations` | Get all active conversation threads |
| `GET` | `/api/chat/:userId` | Get decrypted chat history with user |
| `PUT` | `/api/chat/read/:userId` | Mark conversation messages as read |

### Uploads (`/api/upload`)
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/upload/profile` | Upload profile avatar |
| `POST` | `/api/upload/feed-image` | Upload feed photo |
| `POST` | `/api/upload/event` | Upload event banner image |
| `POST` | `/api/upload/deal` | Upload deal banner image |
| `POST` | `/api/upload/chat-image` | Upload temporary chat image |

### Admin (`/api/admin`)
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/admin/stats` | Platform statistics (users, events, deals, posts, reports) |
| `GET` | `/api/admin/users` | User management list |
| `PUT` | `/api/admin/block/:id` | Suspend or reactivate user account |

---

## 🧪 Testing

To run the automated edge-case test suite:

```bash
npm test
```

Tests cover:
- Authentication input validation, short passwords, invalid email formats, expired OTPs, brute-force & duplicate prevention.
- Events validation, ongoing vs. upcoming date boundaries, capacity limits, unauthorized edits.
- Feed posting, like/unlike toggles, comments, reports, author deletion checks, and blocked user isolation.
- Deals & Ads unified carousel feeds with live badges.
- Matching logic, mutual match detection, encrypted chat, read receipts.
- Admin stats and moderation controls.
