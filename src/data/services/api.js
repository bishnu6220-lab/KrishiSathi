// Put this file at src/services/api.js
// Frontend .env (project root):  VITE_API_URL=http://localhost:5000/api
// Remove VITE_GEMINI_API_KEY from the frontend completely: the AI now runs on the backend.

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const TOKEN_KEY = 'krishisathi_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// The backend stores roles in lowercase; App.jsx uses FARMER / DEALER / ADMIN.
export const roleToUi = (role) => String(role || 'farmer').toUpperCase();

const qs = (params = {}) => {
  const q = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== 'All')
  ).toString();
  return q ? `?${q}` : '';
};

export const api = {
  // ---- auth ----
  async register(payload) {
    const data = await request('/auth/register', { method: 'POST', body: payload, auth: false });
    setToken(data.token);
    return { ...data.user, role: roleToUi(data.user.role) };
  },
  async login(email, password) {
    const data = await request('/auth/login', { method: 'POST', body: { email, password }, auth: false });
    setToken(data.token);
    return { ...data.user, role: roleToUi(data.user.role) };
  },
  async me() {
    const data = await request('/auth/me');
    return { ...data.user, role: roleToUi(data.user.role) };
  },
  logout: () => setToken(null),

  // ---- posts (response already matches App.jsx: id, likes, isLiked, isSaved, comments) ----
  getPosts: (params) => request(`/posts${qs(params)}`).then((d) => d.posts),
  createPost: (body) => request('/posts', { method: 'POST', body }).then((d) => d.post),
  likePost: (id) => request(`/posts/${id}/like`, { method: 'PUT' }),
  savePost: (id) => request(`/posts/${id}/save`, { method: 'PUT' }),
  commentPost: (id, text) => request(`/posts/${id}/comments`, { method: 'POST', body: { text } }).then((d) => d.comments),

  // ---- reels ----
  getReels: () => request('/reels').then((d) => d.reels),
  likeReel: (id) => request(`/reels/${id}/like`, { method: 'PUT' }),

  // ---- marketplace ----
  getProducts: (params) => request(`/products${qs(params)}`, { auth: false }).then((d) => d.products),
  getMyProducts: () => request('/products/mine').then((d) => d.products),
  createProduct: (body) => request('/products', { method: 'POST', body }).then((d) => d.product),
  // cart items in App.jsx are { ...product, qty } with product.id or _id
  placeOrder: (cart, shippingAddress, note) =>
    request('/orders', {
      method: 'POST',
      body: {
        items: cart.map((i) => ({ product: i._id || i.id, quantity: i.qty })),
        shippingAddress,
        paymentMethod: 'COD',
        note,
      },
    }).then((d) => d.order),
  getMyOrders: () => request('/orders/my').then((d) => d.orders),

  // ---- community ----
  getDiscussions: (params) => request(`/discussions${qs(params)}`, { auth: false }).then((d) => d.discussions),

  // ---- dealers ----
  getDealers: (params) => request(`/dealers${qs(params)}`, { auth: false }).then((d) => d.dealers),
  getDealerStats: () => request('/dealers/dashboard/stats').then((d) => d.stats),
  verifyDealer: (id, verified) => request(`/dealers/${id}/verify`, { method: 'PUT', body: { verified } }),

  // ---- messages (mine === true -> sender 'user', otherwise 'dealer', as App.jsx renders) ----
  getConversations: () => request('/messages/conversations').then((d) => d.conversations),
  async getMessages(userId) {
    const d = await request(`/messages/${userId}`);
    return d.messages.map((m) => ({
      sender: m.mine ? 'user' : 'dealer',
      text: m.text,
      time: new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }));
  },
  sendMessage: (receiver, text) => request('/messages', { method: 'POST', body: { receiver, text } }),

  // ---- notifications ----
  getNotifications: () => request('/notifications'),
  markAllNotificationsRead: () => request('/notifications/read-all', { method: 'PUT' }),

  // ---- AI (key stays on the server) ----
  askAi: (message, history = []) => request('/ai/chat', { method: 'POST', body: { message, history } }).then((d) => d.reply),
};