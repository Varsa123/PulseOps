
import axios from "axios";

const api = axios.create({
    baseURL: "http://localhost:5000/api",
    headers: {
        "Content-Type": "application/json",
    },
});

// Automatically attach the JWT token to protected API requests.
api.interceptors.request.use((config) => {
    const token = localStorage.getItem("pulseops_token");

    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
});

export default api;
