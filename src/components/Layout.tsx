import { Link, Outlet } from "react-router-dom";
import { useAuth } from "react-oidc-context";
import { cognitoLogoutUrl } from "../auth";
import { LogOut, Cloud, LayoutDashboard } from "lucide-react"; // Iconos

export default function Layout() {
	const auth = useAuth();
	const groups: string[] = (auth.user?.profile["cognito:groups"] as string[]) ?? [];

	const handleLogout = () => {
		const url = cognitoLogoutUrl();
		auth.removeUser().finally(() => { window.location.href = url; });
	};

	return (
		<div className="app">
			<header>
				<Link to="/" className="logo">
					{/* Si tienes un logo propio: <img src="/logo.svg" alt="Logo" width={24} /> */}
					<Cloud size={24} /> 
					CloudEvaluacion
				</Link>
				<nav>
					<Link to="/">Home</Link>
					{groups.includes("Admin") && <Link to="/admin">Admin</Link>}
					{groups.includes("Teacher") && <Link to="/teacher">Teacher</Link>}
					{groups.includes("Student") && <Link to="/student">Student</Link>}
				</nav>
				<div className="user">
					<span className="muted">{auth.user?.profile.email as string}</span>
					<button className="secondary" onClick={handleLogout}>
						<LogOut size={16} /> Logout
					</button>
				</div>
			</header>
			<main>
				<Outlet />
			</main>
		</div>
	);
}