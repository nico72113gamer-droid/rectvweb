# Rec TV

A responsive 24/7 video-channel website frontend. This repository currently contains the web structure only; the backend/server has not been built yet.

## Features

- Continuous video playback with automatic next-video playback.
- Public channel queue and viewer count.
- Admin panel protected by a server-validated numeric PIN.
- Multi-video upload, deletion, and queue reordering.
- Chat name prompt and live chat display.
- Responsive desktop and mobile layout.

## Connect a server

Set `API_BASE` in `app.js` to the backend server URL. The frontend expects these API routes:

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/rec-tv/state` | Returns queue, current video, and viewer count |
| POST | `/api/rec-tv/admin/login` | Checks numeric PIN and returns an admin session token |
| POST | `/api/rec-tv/admin/videos` | Uploads one video as multipart form data, field name `video` |
| DELETE | `/api/rec-tv/admin/videos/:id` | Deletes a video |
| PUT | `/api/rec-tv/admin/queue` | Saves queue order with `{"videoIds":["..."]}` |
| GET | `/api/rec-tv/chat?after=...` | Returns new chat messages |
| POST | `/api/rec-tv/chat` | Sends `{"name":"...","text":"..."}` |

### Example state response

```json
{
  "queue": [
    {
      "id": "video-1",
      "title": "Channel video",
      "filename": "channel-video.mp4",
      "playbackUrl": "https://media.example.com/channel-video.mp4"
    }
  ],
  "currentVideoId": "video-1",
  "viewerCount": 1
}
```

The server should own persistent video metadata, media storage, admin PIN verification, chat messages, and queue state. It should shuffle the queue once per day using a server-side date/timezone rule and provide the resulting order to all viewers. Never put the admin PIN in frontend code or rely on browser storage for shared data.

## Important

This is a frontend structure, not a functioning hosted streaming backend yet. Uploads, shared queue updates, cross-device chat, and persistent data will work once the matching server API and media storage are deployed. The player can play direct browser-compatible video URLs supplied by the server. For a synchronized live channel, the backend should coordinate the current video and playback start time for every viewer.