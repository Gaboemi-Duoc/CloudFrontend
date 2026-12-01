import { useEffect, useState } from "react";
import { useAuth } from "react-oidc-context";
import { api } from "../api";
import type { Course, Payment, Task } from "../types";

const formatCLP = (value?: number) => {
	if (!value || value === 0) return "Gratis";
	return new Intl.NumberFormat('es-CL', {
		style: 'currency',
		currency: 'CLP',
		maximumFractionDigits: 0
	}).format(value);
};

export default function StudentDashboard() {
	const auth = useAuth();
	const token = auth.user?.id_token ?? "";
	const [mine, setMine] = useState<Course[]>([]);
	const [available, setAvailable] = useState<Course[]>([]);
	const [tasks, setTasks] = useState<Task[]>([]);
	const [payments, setPayments] = useState<Payment[]>([]);
	const [error, setError] = useState<string | null>(null);

	// Payment flow state
	const [activePayment, setActivePayment] = useState<Payment | null>(null);
	const [payingCourseId, setPayingCourseId] = useState<number | null>(null);

	const reload = async () => {
		try {
			const [m, a, t, p] = await Promise.all([
				api.studentMyCourses(token),
				api.studentAvailableCourses(token),
				api.studentAllTasks(token),
				api.studentMyPayments(token),
			]);
			setMine(m);
			setAvailable(a);
			setTasks(t);
			setPayments(p);
		} catch (e: unknown) {
			setError(e instanceof Error ? e.message : String(e));
		}
	};

	useEffect(() => {
		if (token) void reload();
	}, [token]);

	const enrollFree = async (id: number) => {
		try {
			await api.studentEnroll(token, id);
			await reload();
		} catch (e: unknown) {
			setError(e instanceof Error ? e.message : String(e));
		}
	};

	const payAndEnroll = async (course: Course) => {
		setPayingCourseId(course.id);
		setError(null);
		try {
			const initial = await api.studentPayForCourse(token, course.id);
			setActivePayment(initial);

			let current = initial;
			for (let i = 0; i < 15; i++) {
				await new Promise((r) => setTimeout(r, 1000));
				
				try {
					current = await api.studentGetPayment(token, initial.id);
					setActivePayment(current);
					if (current.status === "completed" || current.status === "failed") {
						break;
					}
				} catch (pollError) {
					if (pollError instanceof Error && !pollError.message.includes("404")) {
						throw pollError;
					}
				}
			}

			if (current.status === "failed") {
				setError(current.failure_reason ?? "El pago falló");
			} else if (current.status === "completed") {
				await reload();
			} else {
				setError("El pago está tardando más de lo esperado. Revisa tu historial en unos minutos.");
			}
		} catch (e: unknown) {
			setError(e instanceof Error ? e.message : String(e));
		} finally {
			setPayingCourseId(null);
			setActivePayment(null);
		}
	};

	return (
		<section>
			<h1>Panel de Estudiante</h1>
			{error && <p className="error">{error}</p>}

			{activePayment && (
				<div className="card" style={{ borderLeft: "4px solid #2563eb" }}>
					<h3>💳 Procesando pago…</h3>
					<p>
						Curso: <b>{activePayment.course_name}</b> ·{" "}
						{formatCLP(activePayment.amount)}{" "}
					</p>
					<p>
						Estado Kafka:{" "}
						<code>{activePayment.status}</code>
					</p>
				</div>
			)}

			{/* --- MIS CURSOS Y SUS TAREAS ANIDADAS --- */}
			<div className="card">
				<h3>Mis cursos</h3>
				<ul>
					{mine.map((c) => {
						// Filtramos las tareas que pertenecen a este curso
						const courseTasks = tasks.filter((t) => t.course_id === c.id);

						return (
							<li key={c.id} style={{ marginBottom: "1.5rem" }}>
								<div style={{ fontSize: "1.1em", marginBottom: "0.5rem" }}>
									<strong>#{c.id} — {c.name}</strong>{" "}
									<span className="muted">({c.teacher_id})</span>
								</div>
								
								{/* Lista anidada de tareas */}
								{courseTasks.length > 0 ? (
									<ul style={{ marginTop: "0", marginLeft: "1.5rem", padding: "0" }}>
										{courseTasks.map((t) => (
											<li key={t.id} style={{ marginBottom: "0.5rem" }}>
												📝 <b>{t.title}</b>
												{t.due_date ? ` — vence ${t.due_date}` : ""}
												{t.description && <div className="muted" style={{ fontSize: "0.9em" }}>{t.description}</div>}
											</li>
										))}
									</ul>
								) : (
									<div className="muted" style={{ marginLeft: "1.5rem", fontSize: "0.9em" }}>
										No hay tareas asignadas para este curso.
									</div>
								)}
							</li>
						);
					})}
					{mine.length === 0 && <li>Aún no estás inscrito en ningún curso.</li>}
				</ul>
			</div>

			<div className="card">
				<h3>Cursos disponibles</h3>
				<ul>
					{available.map((c) => {
						const isFree = !c.price || c.price === 0;
						const isPaying = payingCourseId === c.id;
						return (
							<li key={c.id}>
								#{c.id} — {c.name}{" "}
								<span className="muted">
									{formatCLP(c.price)}
								</span>{" "}
								<button
									disabled={isPaying || payingCourseId !== null}
									onClick={() =>
										isFree ? void enrollFree(c.id) : void payAndEnroll(c)
									}
								>
									{isPaying
										? "Pagando…"
										: isFree
											? "Inscribirse"
											: "Comprar e Inscribirse"}
								</button>
							</li>
						);
					})}
					{available.length === 0 && <li>No hay cursos disponibles.</li>}
				</ul>
			</div>

			<div className="card">
				<h3>Historial de pagos</h3>
				<table>
					<thead>
						<tr>
							<th>Pago</th>
							<th>Curso</th>
							<th>Monto</th>
							<th>Estado</th>
						</tr>
					</thead>
					<tbody>
						{payments.map((p) => (
							<tr key={p.id}>
								<td>
									<code>{p.id.slice(0, 8)}…</code>
								</td>
								<td>{p.course_name}</td>
								<td>
									{formatCLP(p.amount)}
								</td>
								<td>
									<span
										className={
											p.status === "completed"
												? "ok"
												: p.status === "failed"
													? "error"
													: "muted"
										}
									>
										{p.status}
									</span>
								</td>
							</tr>
						))}
						{payments.length === 0 && (
							<tr>
								<td colSpan={4} className="muted">
									No hay pagos todavía.
								</td>
							</tr>
						)}
					</tbody>
				</table>
			</div>
		</section>
	);
}