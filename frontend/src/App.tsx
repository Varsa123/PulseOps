
import { useState } from "react";
import Auth from "./Auth";
import Dashboard from "./Dashboard";

function App() {
    const [isAuthenticated, setIsAuthenticated] = useState(
        () => Boolean(localStorage.getItem("pulseops_token"))
    );

    const handleLoginSuccess = () => {
        setIsAuthenticated(true);
    };

    const handleLogout = () => {
        localStorage.removeItem("pulseops_token");
        localStorage.removeItem("pulseops_user");
        setIsAuthenticated(false);
    };

    if (!isAuthenticated) {
        return <Auth onLoginSuccess={handleLoginSuccess} />;
    }

    return (
        <>
            <Dashboard />

            <button
                onClick={handleLogout}
                className="fixed bottom-5 right-5 z-50 rounded-lg border border-white/10 bg-[#18181b] px-4 py-2.5 text-sm font-medium text-zinc-300 shadow-lg transition hover:bg-red-500/15 hover:text-red-400"
            >
                Log out
            </button>
        </>
    );
}

export default App;
