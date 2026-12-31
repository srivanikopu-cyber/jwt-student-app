
import React, { useState, useEffect, useCallback, useRef } from "react";
import axios from "axios";
import Swal from "sweetalert2";
import "./App.css";

const API = "http://localhost:5000/api";

const alertBox = Swal.mixin({
    background: "#ffffff",
    color: "#26324a",
    confirmButtonColor: "#6366f1",
    cancelButtonColor: "#64748b",
    buttonsStyling: true,
    customClass: {
        popup: "custom-swal-popup",
        title: "custom-swal-title",
        confirmButton: "custom-swal-confirm",
        cancelButton: "custom-swal-cancel"
    }
});

function StudentAvatar({ photo, name, size = "" }) {
    const [imageError, setImageError] = useState(false);

    useEffect(() => {
        setImageError(false);
    }, [photo]);

    const initials = name ? name.trim().charAt(0).toUpperCase() : "S";

    if (photo && !imageError) {
        return (
            <img
                src={photo}
                alt={`${name || "Student"} profile`}
                className={`student-avatar ${size}`}
                onError={() => setImageError(true)}
            />
        );
    }

    return (
        <div className={`student-avatar avatar-fallback ${size}`}>
            {initials}
        </div>
    );
}

function App() {
    // Authentication
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [token, setToken] = useState(
        localStorage.getItem("token") || ""
    );

    // Student form
    const [students, setStudents] = useState([]);
    const [studentId, setStudentId] = useState("");
    const [name, setName] = useState("");
    const [course, setCourse] = useState("");
    const [photo, setPhoto] = useState("");
    const [editId, setEditId] = useState(null);

    // Dashboard
    const [search, setSearch] = useState("");
    const [courseFilter, setCourseFilter] = useState("All");
    const [sortBy, setSortBy] = useState("name");
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);

    const fileInputRef = useRef(null);

    // Fetch students
    const fetchStudents = useCallback(async () => {
        if (!token) return;

        try {
            setLoading(true);

            const response = await axios.get(`${API}/students`, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            if (!Array.isArray(response.data.students)) {
                throw new Error("Invalid student data received.");
            }

            setStudents(response.data.students);
        } catch (error) {
            console.error("Fetch students error:", error);

            if (error.response?.status === 401) {
                logout();
                return;
            }

            alertBox.fire({
                icon: "error",
                title: "Unable to load students",
                text:
                    error.response?.data?.message ||
                    error.message ||
                    "Please check whether your backend is running."
            });
        } finally {
            setLoading(false);
        }
    }, [token]);

    // Reset form
    const resetForm = () => {
        setStudentId("");
        setName("");
        setCourse("");
        setPhoto("");
        setEditId(null);

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    // Logout
    const logout = () => {
        localStorage.removeItem("token");

        setToken("");
        setStudents([]);
        setUsername("");
        setPassword("");
        resetForm();

        alertBox.fire({
            icon: "success",
            title: "Logged out successfully!",
            text: "You have been logged out."
        });
    };

    useEffect(() => {
        if (token) fetchStudents();
    }, [token, fetchStudents]);

    // Login
    const handleLogin = async (e) => {
        e.preventDefault();

        if (!username.trim() || !password.trim()) {
            alertBox.fire({
                icon: "warning",
                title: "Missing details",
                text: "Please enter your username and password."
            });
            return;
        }

        try {
            setLoading(true);

            const response = await axios.post(`${API}/login`, {
                username: username.trim(),
                password
            });

            const receivedToken = response.data.token;

            if (!receivedToken) {
                throw new Error("Token was not received from server.");
            }

            localStorage.setItem("token", receivedToken);
            setToken(receivedToken);

            alertBox.fire({
                icon: "success",
                title: "Welcome!",
                text: "Login successful.",
                timer: 1500,
                showConfirmButton: false
            });
        } catch (error) {
            alertBox.fire({
                icon: "error",
                title: "Login failed",
                text:
                    error.response?.data?.message ||
                    "Invalid username or password."
            });
        } finally {
            setLoading(false);
        }
    };

    // Photo upload - maximum 5 MB
    const handlePhotoChange = (e) => {
        const file = e.target.files?.[0];

        if (!file) return;

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.type)) {
            alertBox.fire({
                icon: "warning",
                title: "Invalid file",
                text: "Please select JPG, PNG or WEBP image."
            });
            e.target.value = "";
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            alertBox.fire({
                icon: "warning",
                title: "Image too large",
                text: "Please choose an image smaller than 5 MB."
            });
            e.target.value = "";
            return;
        }

        const reader = new FileReader();

        reader.onloadend = () => {
            if (typeof reader.result === "string") {
                setPhoto(reader.result);
            }
        };

        reader.onerror = () => {
            alertBox.fire({
                icon: "error",
                title: "Photo error",
                text: "Unable to read this image."
            });
        };

        reader.readAsDataURL(file);
    };

    const removePhoto = () => {
        setPhoto("");

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    // Add or update student
    const handleSubmit = async (e) => {
        e.preventDefault();

        const cleanId = studentId.trim();
        const cleanName = name.trim();
        const cleanCourse = course.trim();

        if (!cleanId || !/^[1-9]\d*$/.test(cleanId)) {
            alertBox.fire({
                icon: "warning",
                title: "Invalid Student ID",
                text: "Please enter a valid positive whole-number Student ID."
            });
            return;
        }

        if (!cleanName || !cleanCourse) {
            alertBox.fire({
                icon: "warning",
                title: "Required fields",
                text: "Please enter student name and course."
            });
            return;
        }

        if (saving) return;

        const wasEditing = editId !== null;

        // ID is now sent for both adding and editing.
        const studentData = {
            id: Number(cleanId),
            name: cleanName,
            course: cleanCourse,
            photo
        };

        try {
            setSaving(true);

            let response;

            if (wasEditing) {
                // Original ID is used to locate the student.
                response = await axios.put(
                    `${API}/students/${editId}`,
                    studentData,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    }
                );
            } else {
                response = await axios.post(
                    `${API}/students`,
                    studentData,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    }
                );
            }

            resetForm();
            await fetchStudents();

            alertBox.fire({
                icon: "success",
                title: wasEditing ? "Student updated!" : "Student added!",
                text:
                    response.data?.message ||
                    "Student details saved successfully.",
                timer: 1600,
                showConfirmButton: false
            });
        } catch (error) {
            console.error("Save student error:", error);

            if (error.response?.status === 409) {
                alertBox.fire({
                    icon: "warning",
                    title: "Duplicate Record!",
                    text:
                        error.response.data?.message ||
                        "This Student ID or student name and course already exists."
                });
            } else {
                alertBox.fire({
                    icon: "error",
                    title: wasEditing ? "Update failed" : "Unable to add student",
                    text:
                        error.response?.data?.message ||
                        "Something went wrong. Please try again."
                });
            }
        } finally {
            setSaving(false);
        }
    };

    // Edit student
    const handleEdit = (student) => {
        setEditId(student.id);
        setStudentId(String(student.id));
        setName(student.name || "");
        setCourse(student.course || "");
        setPhoto(student.photo || "");

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });
    };

    const cancelEdit = () => {
        resetForm();
    };

    // View student photo and details
    const handleViewDetails = (student) => {
        const escapeHTML = (value) =>
            String(value ?? "")
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;")
                .replace(/'/g, "&#039;");

        const safeName = escapeHTML(student.name || "Student");
        const safeCourse = escapeHTML(student.course || "Not available");
        const safePhoto = student.photo ? escapeHTML(student.photo) : "";

        const photoHTML = safePhoto
            ? `
                <img
                    src="${safePhoto}"
                    alt="${safeName}"
                    style="
                        width:170px;
                        height:170px;
                        object-fit:cover;
                        border-radius:50%;
                        margin:10px auto 20px;
                        display:block;
                        border:4px solid #6366f1;
                    "
                    onerror="this.style.display='none'"
                />
            `
            : `
                <div style="
                    width:120px;
                    height:120px;
                    border-radius:50%;
                    background:#e0e7ff;
                    color:#4338ca;
                    font-size:45px;
                    display:flex;
                    align-items:center;
                    justify-content:center;
                    margin:15px auto;
                ">
                    ${safeName.charAt(0).toUpperCase()}
                </div>
            `;

        alertBox.fire({
            title: "Student Profile",
            html: `
                ${photoHTML}
                <div style="
                    text-align:left;
                    padding:10px 20px;
                    line-height:2;
                    font-size:16px;
                ">
                    <p><b>Student ID:</b> ${escapeHTML(student.id)}</p>
                    <p><b>Name:</b> ${safeName}</p>
                    <p><b>Course:</b> ${safeCourse}</p>
                </div>
            `,
            confirmButtonText: "Close",
            width: "400px"
        });
    };

    // Delete student
    const handleDelete = async (id) => {
        const result = await alertBox.fire({
            icon: "warning",
            title: "Delete student?",
            text: "Are you sure you want to delete this student?",
            showCancelButton: true,
            confirmButtonText: "Yes, delete",
            cancelButtonText: "Cancel",
            reverseButtons: true
        });

        if (!result.isConfirmed) return;

        try {
            const response = await axios.delete(
                `${API}/students/${id}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            if (editId === id) resetForm();

            await fetchStudents();

            alertBox.fire({
                icon: "success",
                title: "Deleted!",
                text:
                    response.data?.message ||
                    "Student deleted successfully."
            });
        } catch (error) {
            alertBox.fire({
                icon: "error",
                title: "Delete failed",
                text:
                    error.response?.data?.message ||
                    "Unable to delete student."
            });
        }
    };

    // Courses
    const courses = [
        ...new Set(
            students
                .map(student => student.course)
                .filter(Boolean)
        )
    ].sort();

    // Search, filter and sort
    const filteredStudents = students
        .filter(student => {
            const searchText = search.toLowerCase().trim();

            const matchesSearch =
                String(student.id).toLowerCase().includes(searchText) ||
                (student.name || "").toLowerCase().includes(searchText) ||
                (student.course || "").toLowerCase().includes(searchText);

            const matchesCourse =
                courseFilter === "All" ||
                student.course === courseFilter;

            return matchesSearch && matchesCourse;
        })
        .sort((a, b) => {
            if (sortBy === "id") {
                return Number(a.id) - Number(b.id);
            }

            return (a.name || "").localeCompare(b.name || "");
        });

    // Login screen
    if (!token) {
        return (
            <div className="container">
                <div className="login-card">
                    <h1>🎓 Student Management</h1>
                    <p>Login to manage student records</p>

                    <form onSubmit={handleLogin} className="login">
                        <h2>User Login</h2>

                        <input
                            type="text"
                            placeholder="Username"
                            value={username}
                            onChange={e => setUsername(e.target.value)}
                            required
                        />

                        <input
                            type="password"
                            placeholder="Password"
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            required
                        />

                        <button type="submit" disabled={loading}>
                            {loading ? "Logging in..." : "Login"}
                        </button>
                    </form>
                </div>
            </div>
        );
    }

    // Dashboard
    return (
        <div className="dashboard">
            <header className="dashboard-header">
                <div>
                    <h1>🎓 Student Dashboard</h1>
                    <p>Manage your student records easily</p>
                </div>

                <button className="logout-btn" onClick={logout}>
                    Logout ↗
                </button>
            </header>

            <section className="welcome-section">
                <div>
                    <h2>Welcome Back! 👋</h2>
                    <p>Manage student information from one place.</p>
                </div>
                <div className="welcome-icon">📚</div>
            </section>

            <section className="stats-container">
                <div className="stat-card">
                    <span className="stat-icon">👨‍🎓</span>
                    <div>
                        <p>Total Students</p>
                        <h2>{students.length}</h2>
                    </div>
                </div>

                <div className="stat-card">
                    <span className="stat-icon">📘</span>
                    <div>
                        <p>Total Courses</p>
                        <h2>{courses.length}</h2>
                    </div>
                </div>

                <div className="stat-card">
                    <span className="stat-icon">🔍</span>
                    <div>
                        <p>Displayed Students</p>
                        <h2>{filteredStudents.length}</h2>
                    </div>
                </div>
            </section>

            {/* ADD / EDIT STUDENT */}
            <section className="student-form-card">
                <div className="section-heading">
                    <div>
                        <h2>
                            {editId !== null
                                ? "✏️ Edit Student"
                                : "➕ Add New Student"}
                        </h2>
                        <p>
                            {editId !== null
                                ? "Update student ID and information"
                                : "Enter the student ID and other details"}
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="student-form">
                    {/* MANUAL STUDENT ID */}
                    <div className="form-group">
                        <label>Student ID</label>

                        <input
                            type="number"
                            placeholder="Enter Student ID"
                            value={studentId}
                            onChange={e => setStudentId(e.target.value)}
                            disabled={saving}
                            min="1"
                            step="1"
                            required
                        />

                        <small>
                            Enter a unique Student ID. Duplicate IDs are not allowed.
                        </small>
                    </div>

                    <div className="form-group">
                        <label>Student Name</label>
                        <input
                            type="text"
                            placeholder="Enter student name"
                            value={name}
                            onChange={e => setName(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label>Course</label>
                        <input
                            type="text"
                            placeholder="Example: ReactJS"
                            value={course}
                            onChange={e => setCourse(e.target.value)}
                            required
                        />
                    </div>

                    {/* PHOTO UPLOAD */}
                    <div className="form-group photo-upload-group">
                        <label>Student Photo</label>

                        <div className="photo-upload-box">
                            <StudentAvatar
                                photo={photo}
                                name={name}
                                size="preview"
                            />

                            <div className="photo-upload-actions">
                                <label
                                    htmlFor="student-photo"
                                    className="choose-photo-btn"
                                >
                                    📷 Choose Photo
                                </label>

                                <input
                                    id="student-photo"
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={handlePhotoChange}
                                    hidden
                                />

                                {photo && (
                                    <button
                                        type="button"
                                        className="remove-photo-btn"
                                        onClick={removePhoto}
                                    >
                                        Remove Photo
                                    </button>
                                )}

                                <small>
                                    JPG, PNG or WEBP. Maximum 5 MB.
                                </small>
                            </div>
                        </div>
                    </div>

                    <div className="form-buttons">
                        <button
                            type="submit"
                            className="add-student-btn"
                            disabled={saving}
                        >
                            {saving
                                ? "Please wait..."
                                : editId !== null
                                    ? "💾 Update Student"
                                    : "➕ Add Student"}
                        </button>

                        {editId !== null && (
                            <button
                                type="button"
                                className="cancel-btn"
                                onClick={cancelEdit}
                                disabled={saving}
                            >
                                Cancel
                            </button>
                        )}
                    </div>
                </form>
            </section>

            {/* STUDENT DIRECTORY */}
            <section className="student-list-card">
                <div className="section-heading">
                    <div>
                        <h2>👨‍🎓 Student Directory</h2>
                        <p>View and manage all student records</p>
                    </div>

                    <button
                        className="refresh-btn"
                        onClick={fetchStudents}
                        disabled={loading}
                    >
                        {loading ? "Loading..." : "↻ Refresh"}
                    </button>
                </div>

                <div className="filter-container">
                    <input
                        type="text"
                        placeholder="🔍 Search by ID, name or course..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        className="search-input"
                    />

                    <select
                        value={courseFilter}
                        onChange={e => setCourseFilter(e.target.value)}
                    >
                        <option value="All">All Courses</option>
                        {courses.map(item => (
                            <option key={item} value={item}>
                                {item}
                            </option>
                        ))}
                    </select>

                    <select
                        value={sortBy}
                        onChange={e => setSortBy(e.target.value)}
                    >
                        <option value="name">Sort by Name</option>
                        <option value="id">Sort by ID</option>
                    </select>
                </div>

                <div className="table-container">
                    <table className="student-table">
                        <thead>
                            <tr>
                                <th>ID</th>
                                <th>Photo</th>
                                <th>Student Name</th>
                                <th>Course</th>
                                <th>Actions</th>
                            </tr>
                        </thead>

                        <tbody>
                            {filteredStudents.length > 0 ? (
                                filteredStudents.map(student => (
                                    <tr key={student.id}>
                                        <td>{student.id}</td>

                                        <td>
                                            <button
                                                type="button"
                                                className="photo-view-btn"
                                                onClick={() =>
                                                    handleViewDetails(student)
                                                }
                                                title="Click to view student details"
                                            >
                                                <StudentAvatar
                                                    photo={student.photo}
                                                    name={student.name}
                                                />
                                            </button>
                                        </td>

                                        <td className="student-name-cell">
                                            {student.name}
                                        </td>

                                        <td>
                                            <span className="course-badge">
                                                {student.course}
                                            </span>
                                        </td>

                                        <td>
                                            <div className="action-buttons">
                                                <button
                                                    type="button"
                                                    className="edit-btn"
                                                    onClick={() =>
                                                        handleEdit(student)
                                                    }
                                                    title="Edit student"
                                                >
                                                    ✏️ Edit
                                                </button>

                                                <button
                                                    type="button"
                                                    className="delete-btn"
                                                    onClick={() =>
                                                        handleDelete(student.id)
                                                    }
                                                    title="Delete student"
                                                >
                                                    🗑️ Delete
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan="5" className="empty-state">
                                        {loading
                                            ? "Loading students..."
                                            : "No students found."}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}

export default App;
