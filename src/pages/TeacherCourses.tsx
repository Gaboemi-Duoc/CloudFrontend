import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "react-oidc-context";
import { api } from "../api";
import type { Course } from "../types";
import { ChevronRight, Book } from "lucide-react";

export default function TeacherCourses() {
	const auth = useAuth();
	const token = auth.user?.id_token ?? "";
	const [courses, setCourses] = useState<Course[]>([]);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!token) return;
		api.teacherMyCourses(token).then(setCourses).catch((e) => setError(e.message));
	}, [token]);

	return (
		<section>
			<h1>Mis Cursos Asignados</h1>
			{error && <div className="error">{error}</div>}
			<div className="card">
				{courses.map((c) => (
					<Link to={`/teacher/${c.id}`} key={c.id} className="list-item" style={{ textDecoration: "none", color: "inherit" }}>
						<div className="flex-row">
							<Book size={20} className="muted" />
							<span style={{ fontWeight: 500 }}>#{c.id} — {c.name}</span>
						</div>
						<ChevronRight size={20} className="muted" />
					</Link>
				))}
				{courses.length === 0 && <p className="muted" style={{ textAlign: "center" }}>No tienes cursos asignados actualmente.</p>}
			</div>
		</section>
	);
}