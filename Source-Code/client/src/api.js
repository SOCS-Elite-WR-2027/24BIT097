const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(
      data.error || `Request failed with status ${response.status}`
    );
    err.status = response.status;
    err.fields = data.fields || {};
    throw err;
  }
  return data;
}

export function fetchHealth() {
  return request('/api/health');
}

export function registerUser(payload) {
  return request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginUser(payload) {
  return request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchCurrentUser() {
  return request('/api/auth/me');
}

export function logoutUser() {
  return request('/api/auth/logout', { method: 'POST' });
}

export function requestPasswordReset(email) {
  return request('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function resetPassword(payload) {
  return request('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchRoleDashboard(role) {
  return request(`/api/dashboard/${role}`);
}

export function createCareRequest(payload) {
  return request('/api/requests', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCareRequest(id, payload) {
  return request(`/api/requests/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteCareRequest(id) {
  return request(`/api/requests/${id}`, {
    method: 'DELETE',
  });
}

export function updateRequestStatus(id, status) {
  return request(`/api/requests/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function respondToOffer(offerId, decision) {
  return request(`/api/offers/${offerId}/respond`, {
    method: 'POST',
    body: JSON.stringify({ decision }),
  });
}

export function markAllNotificationsRead() {
  return request('/api/notifications/read-all', { method: 'PATCH' });
}

export function createCareOffer(requestId, message) {
  return request(`/api/requests/${requestId}/offers`, {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}

export function shareAvailability(payload) {
  return request('/api/availability', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteAvailability(id) {
  return request(`/api/availability/${id}`, { method: 'DELETE' });
}

export function fetchProfile() {
  return request('/api/profile');
}

export function updateProfile(payload) {
  return request('/api/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function fetchDirectory(params = {}) {
  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.role) query.set('role', params.role);
  if (params.neighbourhood) query.set('neighbourhood', params.neighbourhood);
  if (params.verified !== undefined && params.verified !== '') {
    query.set('verified', String(params.verified));
  }
  const qs = query.toString();
  return request(`/api/directory${qs ? `?${qs}` : ''}`);
}

export function fetchConnections() {
  return request('/api/connections');
}

export function sendConnectionRequest(recipientId) {
  return request('/api/connections', {
    method: 'POST',
    body: JSON.stringify({ recipientId }),
  });
}

export function acceptConnection(connectionId) {
  return request(`/api/connections/${connectionId}/accept`, { method: 'POST' });
}

export function rejectConnection(connectionId) {
  return request(`/api/connections/${connectionId}/reject`, { method: 'POST' });
}

export function deleteConnection(connectionId) {
  return request(`/api/connections/${connectionId}`, { method: 'DELETE' });
}

export function fetchOpportunities(params = {}) {
  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.date) query.set('date', params.date);
  if (params.location) query.set('location', params.location);
  if (params.status) query.set('status', params.status);
  if (params.sort) query.set('sort', params.sort);
  if (params.limit) query.set('limit', String(params.limit));
  if (params.offset !== undefined) query.set('offset', String(params.offset));
  const qs = query.toString();
  return request(`/api/opportunities${qs ? `?${qs}` : ''}`);
}

export function fetchRequestDetails(id) {
  return request(`/api/requests/${id}`);
}

// 14. Explore Caregivers (help offers)
export function fetchCaregiverOffers(params = {}) {
  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.location) query.set('location', params.location);
  if (params.date) query.set('date', params.date);
  if (params.age) query.set('age', params.age);
  const qs = query.toString();
  return request(`/api/caregiver-offers${qs ? `?${qs}` : ''}`);
}

export function createCaregiverOffer(payload) {
  return request('/api/caregiver-offers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCaregiverOffer(id, payload) {
  return request(`/api/caregiver-offers/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteCaregiverOffer(id) {
  return request(`/api/caregiver-offers/${id}`, { method: 'DELETE' });
}

// 15. Exchange Lifecycle
export function updateRequestLifecycle(id, status) {
  return request(`/api/requests/${id}/lifecycle`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

// 16. Private Messaging
export function fetchConversations() {
  return request('/api/messages/conversations');
}

export function fetchMessages(partnerId) {
  return request(`/api/messages/${partnerId}`);
}

export function sendMessage(partnerId, body) {
  return request(`/api/messages/${partnerId}`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
}

// 17. Notifications Bell
export function fetchNotifications() {
  return request('/api/notifications');
}

export function markNotificationRead(id) {
  return request(`/api/notifications/${id}/read`, { method: 'PATCH' });
}

// 18. Availability Calendar
export function fetchCalendarAvailability(caregiverId) {
  const qs = caregiverId ? `?caregiverId=${caregiverId}` : '';
  return request(`/api/availability/calendar${qs}`);
}

export function addAvailabilitySlot(payload) {
  return request('/api/availability/slots', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// 19. Reviews & Ratings
export function submitReview(payload) {
  return request('/api/reviews', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchUserReviews(userId) {
  return request(`/api/reviews/user/${userId}`);
}

// 22. Safety, Privacy, Reports & Blocking
export function fetchPrivacySettings() {
  return request('/api/privacy');
}

export function updatePrivacySettings(privacyShareContact) {
  return request('/api/privacy', {
    method: 'PUT',
    body: JSON.stringify({ privacyShareContact }),
  });
}

export function blockUser(blockedId) {
  return request('/api/blocks', {
    method: 'POST',
    body: JSON.stringify({ blockedId }),
  });
}

export function unblockUser(blockedId) {
  return request(`/api/blocks/${blockedId}`, { method: 'DELETE' });
}

export function submitReport(payload) {
  return request('/api/reports', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// 20 & 21. Administrator Overview & Management
export function fetchAdminOverview() {
  return request('/api/admin/overview');
}

export function fetchAdminUsers(params = {}) {
  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.role) query.set('role', params.role);
  if (params.status) query.set('status', params.status);
  const qs = query.toString();
  return request(`/api/admin/users${qs ? `?${qs}` : ''}`);
}

export function adminSetUserSuspended(id, suspended) {
  return request(`/api/admin/users/${id}/suspend`, {
    method: 'PATCH',
    body: JSON.stringify({ suspended }),
  });
}

export function adminSetUserVerified(id, verified) {
  return request(`/api/admin/users/${id}/verify`, {
    method: 'PATCH',
    body: JSON.stringify({ verified }),
  });
}

export function adminDeleteRequest(id) {
  return request(`/api/admin/requests/${id}`, { method: 'DELETE' });
}

export function adminResolveReport(id, status, note) {
  return request(`/api/admin/reports/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, note }),
  });
}

export function fetchItems() {
  return request('/api/items');
}

export function createItem(title) {
  return request('/api/items', {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
}

export function deleteItem(id) {
  return request(`/api/items/${id}`, {
    method: 'DELETE',
  });
}
