import { useEffect, useState } from "react";
import { useAuth } from "react-oidc-context";
import { api } from "../api";
import type { Course, Payment, Task } from "../types";
import { CreditCard, BookOpen, FileText, CheckCircle2, XCircle, Clock, ShoppingCart } from "lucide-react";

const formatCLP = (value?: number) => {
	if (!value || value === 0) return "Gratis";
	return new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(value);
};

export default function StudentDashboard() {
	const auth = useAuth();
	const token = auth.user?.id_token ?? "";
	const [mine, setMine] = useState<Course[]>([]);
	const [available, setAvailable] = useState<Course[]>([]);
	const [tasks, setTasks] = useState<Task[]>([]);
	const [payments, setPayments] = useState<Payment[]>([]);
	const [error, setError] = useState<string | null>(null);

	const [activePayment, setActivePayment] = useState<Payment | null>(null);
	const [payingCourseId, setPayingCourseId] = useState<number | null>(null);

	const reload = async () => {
		try {
			const [m, a, t, p] = await Promise.all([
				api.studentMyCourses(token), api.studentAvailableCourses(token),
				api.studentAllTasks(token), api.studentMyPayments(token),
			]);
			setMine(m); setAvailable(a); setTasks(t); setPayments(p);
		} catch (e: unknown) { setError(e instanceof Error ? e.message : String(e)); }
	};

	useEffect(() => { if (token) void reload(); }, [token]);

	const enrollFree = async (id: number) => {
		try { await api.studentEnroll(token, id); await reload(); } 
		catch (e: unknown) { setError(e instanceof Error ? e.message : String(e)); }
	};

	const payAndEnroll = async (course: Course) => {
		setPayingCourseId(course.id); setError(null);
		try {
			const initial = await api.studentPayForCourse(token, course.id);
			setActivePayment(initial);

			let current = initial;
			for (let i = 0; i < 15; i++) {
				await new Promise((r) => setTimeout(r, 1000));
				try {
					current = await api.studentGetPayment(token, initial.id);
					setActivePayment(current);
					if (current.status === "completed" || current.status === "failed") break;
				} catch (pollError) {
					if (pollError instanceof Error && !pollError.message.includes("404")) throw pollError;
				}
			}

			if (current.status === "failed") setError(current.failure_reason ?? "El pago falló");
			else if (current.status === "completed") await reload();
			else setError("El pago está tardando más de lo esperado.");
		} catch (e: unknown) { setError(e instanceof Error ? e.message : String(e)); } 
		finally { setPayingCourseId(null); setActivePayment(null); }
	};

	return (
		<section>
			<h1>Panel de Estudiante</h1>
			{error && <div className="error">{error}</div>}

			{activePayment && (
				<div className="card" style={{ borderLeft: "4px solid var(--primary)" }}>
					<h3><CreditCard size={20} /> Procesando pago...</h3>
					<div className="flex-row">
						<span>Curso: <b>{activePayment.course_name}</b> | Monto: {formatCLP(activePayment.amount)}</span>
						<span className={`badge ${activePayment.status}`}>{activePayment.status}</span>
					</div>
				</div>
			)}

			<div className="grid-cols-2">
				{/* Mis Cursos */}
				<div className="card">
					<h3><BookOpen size={20} /> Mis Cursos</h3>
					<div>
						{mine.map((c) => {
							const courseTasks = tasks.filter((t) => t.course_id === c.id);
							return (
								<div key={c.id} className="list-item" style={{ flexDirection: "column", alignItems: "flex-start" }}>
									<div style={{ fontWeight: 600 }}>#{c.id} — {c.name}</div>
									<div className="muted" style={{ fontSize: "0.85rem" }}>Prof. {c.teacher_id}</div>
									
									<div className="nested-tasks">
										{courseTasks.map((t) => (
											<div key={t.id} className="task-item">
												<FileText size={16} className="muted" style={{ marginTop: "2px" }} />
												<div>
													<strong>{t.title}</strong>
													{t.due_date && <div className="muted">Vence: {t.due_date}</div>}
													{t.description && <div className="muted">{t.description}</div>}
												</div>
											</div>
										))}
										{courseTasks.length === 0 && <span className="muted" style={{ fontSize: "0.85rem" }}>Sin tareas asignadas.</span>}
									</div>
								</div>
							);
						})}
						{mine.length === 0 && <p className="muted">No estás inscrito en ningún curso.</p>}
					</div>
				</div>

				{/* Cursos Disponibles */}
				<div className="card">
					<h3><ShoppingCart size={20} /> Cursos Disponibles</h3>
					<div>
						{available.map((c) => {
							const isFree = !c.price || c.price === 0;
							const isPaying = payingCourseId === c.id;
							return (
								<div key={c.id} className="list-item">
									<div>
										<div style={{ fontWeight: 500 }}>#{c.id} — {c.name}</div>
										<div className="muted" style={{ fontSize: "0.85rem" }}>{formatCLP(c.price)}</div>
									</div>
									<button
										disabled={isPaying || payingCourseId !== null}
										onClick={() => isFree ? void enrollFree(c.id) : void payAndEnroll(c)}
									>
										{isPaying ? "Pagando..." : isFree ? "Inscribirse" : "Comprar"}
									</button>
								</div>
							);
						})}
						{available.length === 0 && <p className="muted">No hay cursos disponibles.</p>}
					</div>
				</div>
			</div>

			{/* Historial de Pagos */}
			<div className="card">
				<h3><CreditCard size={20} /> Historial de Pagos</h3>
				<div style={{ overflowX: "auto" }}>
					<table>
						<thead>
							<tr>
								<th>ID Pago</th>
								<th>Curso</th>
								<th>Monto</th>
								<th>Estado</th>
							</tr>
						</thead>
						<tbody>
							{payments.map((p) => (
								<tr key={p.id}>
									<td><code style={{ fontSize: "0.8rem", background: "#f1f5f9", padding: "2px 6px", borderRadius: "4px" }}>{p.id.slice(0, 8)}...</code></td>
									<td>{p.course_name}</td>
									<td>{formatCLP(p.amount)}</td>
									<td><span className={`badge ${p.status}`}>{p.status}</span></td>
								</tr>
							))}
							{payments.length === 0 && (
								<tr><td colSpan={4} className="muted" style={{ textAlign: "center" }}>No hay pagos registrados.</td></tr>
							)}
						</tbody>
					</table>
				</div>
			</div>
		</section>
	);
}