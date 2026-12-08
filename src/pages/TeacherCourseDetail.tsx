import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "react-oidc-context";
import { api } from "../api";
import type { Enrollment, Task } from "../types";
import { UserPlus, BookOpen, FileText } from "lucide-react";

export default function TeacherCourseDetail() {
	const { id } = useParams<{ id: string }>();
	const courseId = Number(id);
	const auth = useAuth();
	const token = auth.user?.id_token ?? "";

	const [students, setStudents] = useState<Enrollment[]>([]);
	const [tasks, setTasks] = useState<Task[]>([]);
	const [studentEmail, setStudentEmail] = useState("");
	const [title, setTitle] = useState("");
	const [description, setDescription] = useState("");
	const [dueDate, setDueDate] = useState("");
	const [error, setError] = useState<string | null>(null);

	const reload = async () => {
		try {
			setStudents(await api.teacherStudents(token, courseId));
			setTasks(await api.teacherTasks(token, courseId));
		} catch (e) { setError(e instanceof Error ? e.message : String(e)); }
	};

	useEffect(() => { if (token && courseId) void reload(); }, [token, courseId]);

	const onEnroll = async () => {
		try {
			await api.teacherEnrollStudent(token, courseId, studentEmail);
			setStudentEmail("");
			setTimeout(() => void reload(), 1500);
		} catch (e) { setError(e instanceof Error ? e.message : String(e)); }
	};

	const onCreateTask = async () => {
		try {
			await api.teacherCreateTask(token, courseId, { title, description, dueDate: dueDate || undefined });
			setTitle(""); setDescription(""); setDueDate("");
			setTimeout(() => void reload(), 1500);
		} catch (e) { setError(e instanceof Error ? e.message : String(e)); }
	};

	return (
		<section>
			<h1>Gestión del Curso #{courseId}</h1>
			{error && <div className="error">{error}</div>}

			<div className="grid-cols-2">
				{/* Inscribir Alumno */}
				<div className="card">
					<h3><UserPlus size={20} /> Inscribir Alumno</h3>
					<form onSubmit={(e) => { e.preventDefault(); void onEnroll(); }}>
						<input placeholder="Email del Alumno" value={studentEmail} onChange={(e) => setStudentEmail(e.target.value)} required />
						<button type="submit">Inscribir</button>
					</form>
					<ul style={{ paddingLeft: "1rem", margin: 0 }}>
						{students.map((s) => <li key={s.id} style={{ margin: "0.5rem 0" }}>{s.student_id}</li>)}
						{students.length === 0 && <span className="muted">No hay alumnos.</span>}
					</ul>
				</div>

				{/* Crear Tarea */}
				<div className="card">
					<h3><FileText size={20} /> Nueva Tarea</h3>
					<form onSubmit={(e) => { e.preventDefault(); void onCreateTask(); }}>
						<input placeholder="Título" value={title} onChange={(e) => setTitle(e.target.value)} required />
						<input placeholder="Descripción" value={description} onChange={(e) => setDescription(e.target.value)} />
						<input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
						<button type="submit">Crear</button>
					</form>
				</div>
			</div>

			{/* Lista de Tareas */}
			<div className="card">
				<h3><BookOpen size={20} /> Tareas del Curso</h3>
				<div>
					{tasks.map((t) => (
						<div key={t.id} className="list-item" style={{ flexDirection: "column", alignItems: "flex-start" }}>
							<strong style={{ fontSize: "1.05rem" }}>{t.title}</strong>
							{t.due_date && <span className="badge pending" style={{ marginTop: "0.5rem" }}>Vence: {t.due_date}</span>}
							{t.description && <p className="muted" style={{ marginTop: "0.5rem", marginBottom: 0 }}>{t.description}</p>}
						</div>
					))}
					{tasks.length === 0 && <p className="muted">No hay tareas creadas.</p>}
				</div>
			</div>
		</section>
	);
}