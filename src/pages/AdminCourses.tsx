import { useEffect, useState } from "react";
import { useAuth } from "react-oidc-context";
import { api } from "../api";
import type { Course, Enrollment, Payment } from "../types";

// Función para formatear en pesos chilenos (CLP)
const formatCLP = (value?: number) => {
	if (!value || value === 0) return "Gratis";
	return new Intl.NumberFormat('es-CL', {
		style: 'currency',
		currency: 'CLP',
		maximumFractionDigits: 0
	}).format(value);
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

	// --- Nuevos estados para editar el precio ---
	const [editingPriceId, setEditingPriceId] = useState<number | null>(null);
	const [editPriceValue, setEditPriceValue] = useState<number>(0);

	const [generating, setGenerating] = useState(false);
	const [reportMsg, setReportMsg] = useState("");
	const [payments, setPayments] = useState<Payment[]>([]);

	const load = () => {
		api.adminListCourses(token).then(setCourses).catch((e) => setError(e.message));
		api.adminListPayments(token).then(setPayments).catch(() => {});
	};

	useEffect(() => {
		if (token) load();
	}, [token]);

	const onCreate = async () => {
		try {
			await api.adminCreateCourse(token, { name, description, teacherId, price });
			setName("");
			setDescription("");
			setTeacherId("");
			setPrice(0);
			setTimeout(() => load(), 1500); 
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		}
	};

	const onSelect = async (id: number) => {
		setSelected(id);
		setStudents(await api.adminListStudents(token, id));
	};

	const onDelete = async (id: number) => {
		if (!confirm("¿Eliminar este curso?")) return;
		try {
			await api.adminDeleteCourse(token, id);
			if (selected === id) setSelected(null);
			setTimeout(() => load(), 1500);
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
			load();
		}
	};

	const onEnroll = async () => {
		if (!selected) return;
		try {
			await api.adminEnrollStudent(token, selected, studentEmail);
			setStudentEmail("");
			setTimeout(async () => {
				setStudents(await api.adminListStudents(token, selected));
			}, 1500);
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		}
	};

	const onSavePrice = async (id: number) => {
		try {
			await api.adminUpdateCoursePrice(token, id, editPriceValue);
			setEditingPriceId(null);
			setTimeout(() => load(), 1500);
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		}
	};

	const onGenerateReport = async () => {
		try {
			setGenerating(true);
			setReportMsg("Generando reporte...");
			await api.adminGenerateReport(token);
			setReportMsg(`✅ ¡Generación de reporte iniciada! Revisa las notificaciones en unos segundos.`);
		} catch (e) {
			setReportMsg(`❌ Error: ${e instanceof Error ? e.message : String(e)}`);
		} finally {
			setGenerating(false);
		}
	};

	return (
		<section>
			<h1>Admin · Cursos</h1>
			{error && <p className="error">{error}</p>}

			{/* --- REPORT GENERATION UI --- */}
			<div className="card" style={{ marginBottom: "1.5rem" }}>
				<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
					<h3 style={{ margin: 0 }}>💸 Pagos recientes (Kafka stream)</h3>
					<div>
						<button onClick={() => load()} style={{ marginRight: "0.5rem" }}>
							Actualizar
						</button>
						<button onClick={onGenerateReport} disabled={generating}>
							{generating ? "Generando…" : "Generar Reporte"}
						</button>
					</div>
				</div>
				{reportMsg && <p style={{ marginTop: "0.5rem", fontSize: "0.9em" }}>{reportMsg}</p>}

				<table style={{ marginTop: "0.75rem" }}>
					<thead>
						<tr>
							<th>Pago</th>
							<th>Estudiante</th>
							<th>Curso</th>
							<th>Monto</th>
							<th>Estado</th>
						</tr>
					</thead>
					<tbody>
						{payments.map((p) => (
							<tr key={p.id}>
								<td><code>{p.id.slice(0, 8)}…</code></td>
								<td>{p.student_id}</td>
								<td>{p.course_name}</td>
								<td>{formatCLP(p.amount)}</td>
								<td>{p.status}</td>
							</tr>
						))}
						{payments.length === 0 && (
							<tr><td colSpan={5} className="muted">No hay pagos todavía.</td></tr>
						)}
					</tbody>
				</table>
			</div>

			<form
				className="card"
				onSubmit={(e) => {
					e.preventDefault();
					void onCreate();
				}}
			>
				<h3>Crear curso</h3>
				<input placeholder="Nombre" value={name} onChange={(e) => setName(e.target.value)} required />
				<input placeholder="Descripción" value={description} onChange={(e) => setDescription(e.target.value)} />
				<input placeholder="Email del profesor (Cognito)" value={teacherId} onChange={(e) => setTeacherId(e.target.value)} required />
				<input type="number" placeholder="Precio en CLP (ej: 10000)" value={price} onChange={(e) => setPrice(parseInt(e.target.value) || 0)} min="0" />
				<button type="submit">Crear</button>
			</form>

			<table className="card">
				<thead>
					<tr>
						<th>ID</th>
						<th>Nombre</th>
						<th>Profesor</th>
						<th>Precio</th>
						<th />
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
									<div style={{ display: "flex", gap: "5px" }}>
										<input
											type="number"
											value={editPriceValue}
											onChange={(e) => setEditPriceValue(parseInt(e.target.value) || 0)}
											style={{ width: "100px" }}
										/>
										<button onClick={() => onSavePrice(c.id)}>Guardar</button>
										<button onClick={() => setEditingPriceId(null)}>Cancelar</button>
									</div>
								) : (
									<div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
										<span>{formatCLP(c.price)}</span>
										<button onClick={() => {
											setEditingPriceId(c.id);
											setEditPriceValue(c.price || 0);
										}}>Editar</button>
									</div>
								)}
							</td>
							<td>
								<button onClick={() => onSelect(c.id)}>Estudiantes</button>{" "}
								<button onClick={() => onDelete(c.id)}>Eliminar</button>
							</td>
						</tr>
					))}
				</tbody>
			</table>

			{selected !== null && (
				<div className="card">
					<h3>Estudiantes inscritos en el curso #{selected}</h3>
					<form onSubmit={(e) => { e.preventDefault(); void onEnroll(); }}>
						<input placeholder="Email del estudiante (Cognito)" value={studentEmail} onChange={(e) => setStudentEmail(e.target.value)} required />
						<button type="submit">Inscribir</button>
					</form>
					<ul>
						{students.map((s) => (
							<li key={s.id}>{s.student_id}</li>
						))}
					</ul>
				</div>
			)}
		</section>
	);
}