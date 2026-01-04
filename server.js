// require('dotenv').config();
// const express = require('express');
// const cors = require('cors');
// const axios = require('axios');
// const multer = require('multer');
// const { createClient } = require('@supabase/supabase-js');

// const app = express();
// const port = process.env.PORT || 5000;

// // --- CONFIGURATION ---
// app.use(cors());
// app.use(express.json());

// // Initialize Supabase
// const supabase = createClient(
//     process.env.SUPABASE_URL,
//     process.env.SUPABASE_ANON_KEY
// );

// // Multer Config: Memory storage for direct transfer to Supabase Storage
// const upload = multer({ storage: multer.memoryStorage() });

// // --- MIDDLEWARE: Auth Verification ---
// // Validates the Supabase JWT sent from the React frontend
// const authenticateUser = async (req, res, next) => {
//     const token = req.headers.authorization?.split(' ')[1];
//     if (!token) return res.status(401).json({ error: 'No token provided' });

//     const { data: { user }, error } = await supabase.auth.getUser(token);
//     if (error || !user) return res.status(401).json({ error: 'Invalid token' });

//     req.user = user;
//     next();
// };

// // --- SECTION 1: EXTERNAL FREE MUSIC (JAMENDO API) ---

// // Get trending free music from Jamendo to show on the Home/Explore page
// app.get('/api/external/discover', async (req, res) => {
//     try {
//         const response = await axios.get('https://api.jamendo.com/v3.0/tracks/', {
//             params: {
//                 client_id: process.env.JAMENDO_CLIENT_ID,
//                 format: 'json',
//                 limit: 20,
//                 order: 'popularity_month',
//                 include: 'musicinfo',
//                 audioformat: 'mp32'
//             }
//         });

//         const tracks = response.data.results.map(item => ({
//             id: item.id,
//             title: item.name,
//             artist: item.artist_name,
//             category: item.musicinfo.genre || 'Independent',
//             cover_image: item.album_image || item.image,
//             file_url: item.audio, 
//             source: 'Jamendo'
//         }));

//         res.json(tracks);
//     } catch (error) {
//         res.status(500).json({ error: "Failed to fetch Jamendo music" });
//     }
// });

// // --- SECTION 2: TRACKS & PODCASTS (INTERNAL DB) ---

// // Browse all internal music with category filtering
// app.get('/api/tracks', async (req, res) => {
//     const { category } = req.query;
//     let query = supabase.from('tracks').select('*');
    
//     if (category) query = query.eq('category', category);

//     const { data, error } = await query;
//     if (error) return res.status(400).json(error);
//     res.json(data);
// });

// // Browse all podcasts
// app.get('/api/podcasts', async (req, res) => {
//     const { data, error } = await supabase.from('podcasts').select('*');
//     if (error) return res.status(400).json(error);
//     res.json(data);
// });

// // SEARCH: Search across music and podcasts
// app.get('/api/search', async (req, res) => {
//     const { query } = req.query;
//     if (!query) return res.json({ tracks: [], podcasts: [] });

//     const tracks = await supabase.from('tracks').select('*').ilike('title', `%${query}%`);
//     const podcasts = await supabase.from('podcasts').select('*').ilike('title', `%${query}%`);

//     res.json({
//         tracks: tracks.data || [],
//         podcasts: podcasts.data || []
//     });
// });

// // --- SECTION 3: PLAYLISTS ---

// // Get user's playlists
// app.get('/api/playlists', authenticateUser, async (req, res) => {
//     const { data, error } = await supabase
//         .from('playlists')
//         .select(`
//             id, name, 
//             playlist_tracks (
//                 tracks (*)
//             )
//         `)
//         .eq('user_id', req.user.id);

//     if (error) return res.status(400).json(error);
//     res.json(data);
// });

// // Create new playlist
// app.post('/api/playlists', authenticateUser, async (req, res) => {
//     const { name } = req.body;
//     const { data, error } = await supabase
//         .from('playlists')
//         .insert([{ name, user_id: req.user.id }])
//         .select();

//     if (error) return res.status(400).json(error);
//     res.json(data[0]);
// });

// // Add track to playlist
// app.post('/api/playlists/add', authenticateUser, async (req, res) => {
//     const { playlist_id, track_id } = req.body;
//     const { error } = await supabase
//         .from('playlist_tracks')
//         .insert([{ playlist_id, track_id }]);

//     if (error) return res.status(400).json(error);
//     res.json({ success: true });
// });

// // --- SECTION 4: RECENTLY PLAYED & RESUME ---

// // Update history (Save last played track and timestamp)
// app.post('/api/history', authenticateUser, async (req, res) => {
//     const { track_id, last_position } = req.body;
//     const { error } = await supabase
//         .from('recently_played')
//         .upsert({ 
//             user_id: req.user.id, 
//             track_id, 
//             last_position, 
//             played_at: new Date() 
//         }, { onConflict: 'user_id, track_id' });

//     if (error) return res.status(400).json(error);
//     res.json({ message: "History updated" });
// });

// // Get recent tracks for "Resume Playing"
// app.get('/api/history', authenticateUser, async (req, res) => {
//     const { data, error } = await supabase
//         .from('recently_played')
//         .select('last_position, tracks(*)')
//         .eq('user_id', req.user.id)
//         .order('played_at', { ascending: false })
//         .limit(10);

//     if (error) return res.status(400).json(error);
//     res.json(data);
// });

// // --- SECTION 5: ADMIN UPLOAD PANEL ---

// app.post('/api/admin/upload', authenticateUser, upload.single('audioFile'), async (req, res) => {
//     // Check if user is the designated admin
//     if (req.user.email !== process.env.ADMIN_EMAIL) {
//         return res.status(403).json({ error: "Access denied. Admin only." });
//     }

//     const file = req.file;
//     const { title, artist, category, type } = req.body; // type: 'track' or 'podcast'

//     if (!file) return res.status(400).json({ error: "No audio file provided" });

//     try {
//         // 1. Upload file to Supabase Bucket 'audio-files'
//         const fileName = `uploads/${Date.now()}_${file.originalname}`;
//         const { error: storageError } = await supabase.storage
//             .from('audio-files')
//             .upload(fileName, file.buffer, { contentType: file.mimetype, upsert: true });

//         if (storageError) throw storageError;

//         // 2. Get the public URL for the player
//         const { data: { publicUrl } } = supabase.storage
//             .from('audio-files')
//             .getPublicUrl(fileName);

//         // 3. Insert metadata into Database
//         const table = type === 'podcast' ? 'podcasts' : 'tracks';
//         const { data: dbData, error: dbError } = await supabase
//             .from(table)
//             .insert([{ title, artist, category, file_url: publicUrl }])
//             .select();

//         if (dbError) throw dbError;

//         res.json({ message: "Upload successful", data: dbData[0] });
//     } catch (err) {
//         res.status(500).json({ error: err.message });
//     }
// });

// // --- START SERVER ---
// app.listen(port, () => {
//     console.log(`Music Streaming Backend running on http://localhost:${port}`);
// });

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const axios = require('axios');
const multer = require('multer');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const port = process.env.PORT || 5000;

// --- CONFIGURATION ---
app.use(cors());
app.use(express.json());

// Initialize Supabase
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY
);

// Multer Config: Memory storage for direct transfer to Supabase Storage
const upload = multer({ storage: multer.memoryStorage() });

// --- MIDDLEWARE: Auth Verification ---
const authenticateUser = async (req, res, next) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token provided' });

    // Verify the JWT with Supabase
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) return res.status(401).json({ error: 'Invalid or expired token' });

    req.user = user;
    next();
};

// --- SECTION 0: AUTHENTICATION (NEW) ---

// REGISTER a new user
app.post('/api/auth/register', async (req, res) => {
    const { email, password } = req.body;
    const { data, error } = await supabase.auth.signUp({
        email,
        password,
    });

    if (error) return res.status(400).json({ error: error.message });
    res.status(201).json({ message: "Registration successful. Check your email for verification.", data });
});

// LOGIN user
app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;
    const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
    });

    if (error) return res.status(401).json({ error: error.message });
    
    // Returns session (access_token) and user details
    res.json({ 
        message: "Login successful", 
        token: data.session.access_token, 
        user: data.user 
    });
});

// LOGOUT user
app.post('/api/auth/logout', async (req, res) => {
    const token = req.headers.authorization?.split(' ')[1];
    
    // We sign out using the client initialized with the user's specific token if possible, 
    // but standard supabase.auth.signOut() handles the current session.
    const { error } = await supabase.auth.signOut();

    if (error) return res.status(500).json({ error: error.message });
    res.json({ message: "Logged out successfully" });
});

// GET CURRENT USER PROFILE
app.get('/api/auth/me', authenticateUser, (req, res) => {
    res.json({ user: req.user });
});


// --- SECTION 1: EXTERNAL FREE MUSIC (JAMENDO API) ---

app.get('/api/external/discover', async (req, res) => {
    try {
        const response = await axios.get('https://api.jamendo.com/v3.0/tracks/', {
            params: {
                client_id: process.env.JAMENDO_CLIENT_ID,
                format: 'json',
                limit: 20,
                order: 'popularity_month',
                include: 'musicinfo',
                audioformat: 'mp32'
            }
        });

        const tracks = response.data.results.map(item => ({
            id: item.id,
            title: item.name,
            artist: item.artist_name,
            category: item.musicinfo.genre || 'Independent',
            cover_image: item.album_image || item.image,
            file_url: item.audio, 
            source: 'Jamendo'
        }));

        res.json(tracks);
    } catch (error) {
        res.status(500).json({ error: "Failed to fetch Jamendo music" });
    }
});

// --- SECTION 2: TRACKS & PODCASTS (INTERNAL DB) ---

app.get('/api/tracks', async (req, res) => {
    const { category } = req.query;
    let query = supabase.from('tracks').select('*');
    if (category) query = query.eq('category', category);
    const { data, error } = await query;
    if (error) return res.status(400).json(error);
    res.json(data);
});

app.get('/api/podcasts', async (req, res) => {
    const { data, error } = await supabase.from('podcasts').select('*');
    if (error) return res.status(400).json(error);
    res.json(data);
});

app.get('/api/search', async (req, res) => {
    const { query } = req.query;
    if (!query) return res.json({ tracks: [], podcasts: [] });
    const tracks = await supabase.from('tracks').select('*').ilike('title', `%${query}%`);
    const podcasts = await supabase.from('podcasts').select('*').ilike('title', `%${query}%`);
    res.json({ tracks: tracks.data || [], podcasts: podcasts.data || [] });
});

// --- SECTION 3: PLAYLISTS ---

app.get('/api/playlists', authenticateUser, async (req, res) => {
    const { data, error } = await supabase
        .from('playlists')
        .select(`id, name, playlist_tracks (tracks (*))`)
        .eq('user_id', req.user.id);
    if (error) return res.status(400).json(error);
    res.json(data);
});

app.post('/api/playlists', authenticateUser, async (req, res) => {
    const { name } = req.body;
    const { data, error } = await supabase
        .from('playlists')
        .insert([{ name, user_id: req.user.id }])
        .select();
    if (error) return res.status(400).json(error);
    res.json(data[0]);
});

app.post('/api/playlists/add', authenticateUser, async (req, res) => {
    const { playlist_id, track_id } = req.body;
    const { error } = await supabase
        .from('playlist_tracks')
        .insert([{ playlist_id, track_id }]);
    if (error) return res.status(400).json(error);
    res.json({ success: true });
});

// --- SECTION 4: RECENTLY PLAYED & RESUME ---

app.post('/api/history', authenticateUser, async (req, res) => {
    const { track_id, last_position } = req.body;
    const { error } = await supabase
        .from('recently_played')
        .upsert({ 
            user_id: req.user.id, 
            track_id, 
            last_position, 
            played_at: new Date() 
        }, { onConflict: 'user_id, track_id' });
    if (error) return res.status(400).json(error);
    res.json({ message: "History updated" });
});

app.get('/api/history', authenticateUser, async (req, res) => {
    const { data, error } = await supabase
        .from('recently_played')
        .select('last_position, tracks(*)')
        .eq('user_id', req.user.id)
        .order('played_at', { ascending: false })
        .limit(10);
    if (error) return res.status(400).json(error);
    res.json(data);
});

// --- SECTION 5: ADMIN UPLOAD PANEL ---

app.post('/api/admin/upload', authenticateUser, upload.single('audioFile'), async (req, res) => {
    if (req.user.email !== process.env.ADMIN_EMAIL) {
        return res.status(403).json({ error: "Access denied. Admin only." });
    }
    const file = req.file;
    const { title, artist, category, type } = req.body;
    if (!file) return res.status(400).json({ error: "No audio file provided" });

    try {
        const fileName = `uploads/${Date.now()}_${file.originalname}`;
        const { error: storageError } = await supabase.storage
            .from('audio-files')
            .upload(fileName, file.buffer, { contentType: file.mimetype, upsert: true });

        if (storageError) throw storageError;

        const { data: { publicUrl } } = supabase.storage
            .from('audio-files')
            .getPublicUrl(fileName);

        const table = type === 'podcast' ? 'podcasts' : 'tracks';
        const { data: dbData, error: dbError } = await supabase
            .from(table)
            .insert([{ title, artist, category, file_url: publicUrl }])
            .select();

        if (dbError) throw dbError;
        res.json({ message: "Upload successful", data: dbData[0] });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Toggle Like
app.post('/api/likes/toggle', authenticateUser, async (req, res) => {
    const { track_id } = req.body;
    const { data: existing } = await supabase.from('likes').select('*').eq('user_id', req.user.id).eq('track_id', track_id).single();

    if (existing) {
        await supabase.from('likes').delete().eq('user_id', req.user.id).eq('track_id', track_id);
        return res.json({ liked: false });
    } else {
        await supabase.from('likes').insert([{ user_id: req.user.id, track_id }]);
        return res.json({ liked: true });
    }
});

// Get Liked Tracks IDs for the UI
app.get('/api/likes/ids', authenticateUser, async (req, res) => {
    const { data, error } = await supabase.from('likes').select('track_id').eq('user_id', req.user.id);
    res.json(data.map(item => item.track_id));
});

// --- START SERVER ---
app.listen(port, () => {
    console.log(`Music Streaming Backend running on http://localhost:${port}`);
});