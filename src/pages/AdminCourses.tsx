import { useEffect, useState } from "react";
import { useAuth } from "react-oidc-context";
import { api } from "../api";
import type { Course, Enrollment, Payment } from "../types";
import { BarChart3, Plus, Edit2, Trash2, Check, X, CreditCard } from "lucide-react";

const formatCLP = (value?: number) => {
	if (!value || value === 0) return "Gratis";
	return new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(value);
};

export default function AdminCourses() {
	const auth = useAuth();
	const token = auth.user?.id_token ?? "";
	const [courses, setCourses] = useState<Course[]>([]);
	const [selected, setSelected] = useState<number | null>(null);
	const [students, setStudents] = useState<Enrollment[]>([]);
	const [error, setError] = useState<string | null>(null);

	const [name, setName] = useState("");
	const [description, setDescription] = useState("");
	const [teacherId, setTeacherId] = useState("");
	const [price, setPrice] = useState(0);
	const [studentEmail, setStudentEmail] = useState("");

	const [editingPriceId, setEditingPriceId] = useState<number | null>(null);
	const [editPriceValue, setEditPriceValue] = useState<number>(0);

	const [generating, setGenerating] = useState(false);
	const [reportMsg, setReportMsg] = useState("");
	const [payments, setPayments] = useState<Payment[]>([]);

	const load = () => {
		api.adminListCourses(token).then(setCourses).catch((e) => setError(e.message));
		api.adminListPayments(token).then(setPayments).catch(() => {});
	};

	useEffect(() => { if (token) load(); }, [token]);

	const onCreate = async () => {
		try {
			await api.adminCreateCourse(token, { name, description, teacherId, price });
			setName(""); setDescription(""); setTeacherId(""); setPrice(0);
			setTimeout(() => load(), 1500); 
		} catch (e) { setError(e instanceof Error ? e.message : String(e)); }
	};

	const onDelete = async (id: number) => {
		if (!confirm("¿Eliminar este curso?")) return;
		try {
			await api.adminDeleteCourse(token, id);
			if (selected === id) setSelected(null);
			setTimeout(() => load(), 1500);
		} catch (e) { setError(e instanceof Error ? e.message : String(e)); load(); }
	};

	const onSavePrice = async (id: number) => {
		try {
			await api.adminUpdateCoursePrice(token, id, editPriceValue);
			setEditingPriceId(null);
			setTimeout(() => load(), 1500);
		} catch (e) { setError(e instanceof Error ? e.message : String(e)); }
	};

	const onGenerateReport = async () => {
		try {
			setGenerating(true); setReportMsg("Generando reporte...");
			await api.adminGenerateReport(token);
			setReportMsg(`Reporte solicitado correctamente. Revisa las notificaciones.`);
		} catch (e) { setReportMsg(`Error: ${e instanceof Error ? e.message : String(e)}`); } 
		finally { setGenerating(false); }
	};

	return (
		<section>
			<h1>Administración de Cursos</h1>
			{error && <div className="error">{error}</div>}

			{/* Generador de Reportes y Pagos */}
			<div className="card">
				<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
					<h3 style={{ margin: 0 }}><BarChart3 size={20} /> Reportes y Pagos</h3>
					<div className="flex-row">
						<button className="secondary" onClick={() => load()}>Actualizar</button>
						<button onClick={onGenerateReport} disabled={generating}>
							{generating ? "Generando..." : "Generar Reporte"}
						</button>
					</div>
				</div>
				{reportMsg && <div className={reportMsg.includes("Error") ? "error" : "success"} style={{ marginBottom: "1rem" }}>{reportMsg}</div>}
				
				<div style={{ overflowX: "auto" }}>
					<table>
						<thead>
							<tr>
								<th>ID Pago</th>
								<th>Estudiante</th>
								<th>Curso</th>
								<th>Monto</th>
								<th>Estado</th>
							</tr>
						</thead>
						<tbody>
							{payments.map((p) => (
								<tr key={p.id}>
									<td><code>{p.id.slice(0, 8)}...</code></td>
									<td>{p.student_id}</td>
									<td>{p.course_name}</td>
									<td>{formatCLP(p.amount)}</td>
									<td><span className={`badge ${p.status}`}>{p.status}</span></td>
								</tr>
							))}
							{payments.length === 0 && <tr><td colSpan={5} className="muted" style={{ textAlign: "center" }}>Sin pagos.</td></tr>}
						</tbody>
					</table>
				</div>
			</div>

			{/* Crear Curso */}
			<div className="card">
				<h3><Plus size={20} /> Crear Curso</h3>
				<form onSubmit={(e) => { e.preventDefault(); void onCreate(); }}>
					<input placeholder="Nombre del Curso" value={name} onChange={(e) => setName(e.target.value)} required />
					<input placeholder="Descripción" value={description} onChange={(e) => setDescription(e.target.value)} />
					<input placeholder="Email Profesor" value={teacherId} onChange={(e) => setTeacherId(e.target.value)} required />
					<input type="number" placeholder="Precio (CLP)" value={price} onChange={(e) => setPrice(parseInt(e.target.value) || 0)} min="0" />
					<button type="submit">Crear Curso</button>
				</form>
			</div>

			{/* Tabla de Cursos */}
			<div className="card">
				<h3>Cursos Registrados</h3>
				<div style={{ overflowX: "auto" }}>
					<table>
						<thead>
							<tr>
								<th>ID</th>
								<th>Nombre</th>
								<th>Profesor</th>
								<th>Precio</th>
								<th>Acciones</th>
							</tr>
						</thead>
						<tbody>
							{courses.map((c) => (
								<tr key={c.id}>
									<td>{c.id}</td>
									<td>{c.name}</td>
									<td>{c.teacher_id}</td>
									<td>
										{editingPriceId === c.id ? (
											<div className="flex-row">
												<input type="number" value={editPriceValue} onChange={(e) => setEditPriceValue(parseInt(e.target.value) || 0)} style={{ width: "100px" }} />
												<button onClick={() => onSavePrice(c.id)} style={{ padding: "0.4rem" }}><Check size={16} /></button>
												<button className="secondary" onClick={() => setEditingPriceId(null)} style={{ padding: "0.4rem" }}><X size={16} /></button>
											</div>
										) : (
											<div className="flex-row">
												<span>{formatCLP(c.price)}</span>
												<button className="secondary" onClick={() => { setEditingPriceId(c.id); setEditPriceValue(c.price || 0); }} style={{ padding: "0.2rem 0.4rem", fontSize: "0.8rem" }}>
													<Edit2 size={14} />
												</button>
											</div>
										)}
									</td>
									<td>
										<div className="flex-row">
											<button className="secondary" onClick={() => { setSelected(c.id); api.adminListStudents(token, c.id).then(setStudents); }}>Alumnos</button>
											<button className="danger" onClick={() => onDelete(c.id)} style={{ padding: "0.4rem" }}><Trash2 size={16} /></button>
										</div>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</div>

			{/* Estudiantes del curso seleccionado */}
			{selected !== null && (
				<div className="card" style={{ borderTop: "4px solid var(--primary)" }}>
					<h3>Inscripciones del Curso #{selected}</h3>
					<form onSubmit={(e) => { e.preventDefault(); void api.adminEnrollStudent(token, selected, studentEmail).then(() => { setStudentEmail(""); setTimeout(() => api.adminListStudents(token, selected).then(setStudents), 1500); }); }}>
						<input placeholder="Email del estudiante" value={studentEmail} onChange={(e) => setStudentEmail(e.target.value)} required />
						<button type="submit">Inscribir</button>
					</form>
					<ul style={{ paddingLeft: "1rem", margin: 0 }}>
						{students.map((s) => <li key={s.id} style={{ margin: "0.5rem 0" }}>{s.student_id}</li>)}
						{students.length === 0 && <span className="muted">No hay alumnos inscritos.</span>}
					</ul>
				</div>
			)}
		</section>
	);
}