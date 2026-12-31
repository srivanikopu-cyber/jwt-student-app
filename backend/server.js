
const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
require("dotenv").config();

const app = express();

// =========================================
// CORS CONFIGURATION
// =========================================

const allowedOrigins = [
    "http://localhost:5173",
    process.env.FRONTEND_URL
].filter(Boolean);

app.use(cors({
    origin: function (origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(new Error("Not allowed by CORS"));
    }
}));

app.use(express.json({ limit: "50mb" }));

// =========================================
// JWT CONFIGURATION
// =========================================

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
    console.error("JWT_SECRET is missing in the .env file");
    process.exit(1);
}

// =========================================
// IN-MEMORY DATA
// =========================================

let users = [];

let students = [
    {
        id: 1,
        name: "Ravi",
        course: "Java Full Stack",
        photo: "https://i.pravatar.cc/150?img=12"
    },
    {
        id: 2,
        name: "Kiran",
        course: "ReactJS",
        photo: "https://i.pravatar.cc/150?img=11"
    },
    {
        id: 3,
        name: "Suresh",
        course: "Angular",
        photo: "https://i.pravatar.cc/150?img=13"
    }
];

// =========================================
// INITIALIZE ADMIN USER
// =========================================

async function initializeUser() {
    const hashedPassword = await bcrypt.hash("admin123", 10);

    users = [
        {
            id: 1,
            username: "admin",
            password: hashedPassword
        }
    ];

    console.log("Admin user initialized successfully");
}

// =========================================
// ROOT ROUTE
// =========================================

app.get("/", (req, res) => {
    res.status(200).json({
        message: "JWT Student App Backend is Running Successfully!"
    });
});

// =========================================
// LOGIN ROUTE
// =========================================

app.post("/api/login", async (req, res) => {
    try {
        const { username, password } = req.body;

        if (
            typeof username !== "string" ||
            typeof password !== "string" ||
            !username.trim() ||
            !password
        ) {
            return res.status(400).json({
                message: "Username and password are required"
            });
        }

        const user = users.find(
            u => u.username === username.trim()
        );

        if (!user) {
            return res.status(401).json({
                message: "Invalid username or password"
            });
        }

        const isPasswordValid = await bcrypt.compare(
            password,
            user.password
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                message: "Invalid username or password"
            });
        }

        const token = jwt.sign(
            {
                id: user.id,
                username: user.username
            },
            JWT_SECRET,
            {
                expiresIn: process.env.JWT_EXPIRES_IN || "1h"
            }
        );

        return res.status(200).json({
            message: "Login successful",
            token,
            username: user.username
        });

    } catch (error) {
        console.error("Login error:", error);

        return res.status(500).json({
            message: "Server error during login"
        });
    }
});

// =========================================
// JWT AUTHENTICATION MIDDLEWARE
// =========================================

function verifyToken(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            message: "Access denied. Token is required."
        });
    }

    const token = authHeader.split(" ")[1];

    try {
        const decoded = jwt.verify(token, JWT_SECRET);

        req.user = decoded;

        next();

    } catch (error) {
        return res.status(401).json({
            message: "Invalid or expired token"
        });
    }
}

// =========================================
// VALIDATION FUNCTIONS
// =========================================

function isValidStudentId(id) {
    return Number.isSafeInteger(id) && id > 0;
}

// Check duplicate Student ID
function isDuplicateId(id, excludeId = null) {
    return students.some(student =>
        student.id === id &&
        student.id !== excludeId
    );
}

// Check duplicate name and course
function isDuplicateStudent(name, course, excludeId = null) {
    return students.some(student => {
        const sameName =
            student.name.trim().toLowerCase() ===
            name.trim().toLowerCase();

        const sameCourse =
            student.course.trim().toLowerCase() ===
            course.trim().toLowerCase();

        const differentStudent =
            student.id !== excludeId;

        return sameName && sameCourse && differentStudent;
    });
}

// Validate photo
function isValidPhoto(photo) {
    return photo === undefined || typeof photo === "string";
}

// Check photo size
function isPhotoTooLarge(photo) {
    return (
        typeof photo === "string" &&
        photo.length > 7 * 1024 * 1024
    );
}

// =========================================
// GET ALL STUDENTS
// =========================================

app.get("/api/students", verifyToken, (req, res) => {
    return res.status(200).json({
        message: "Students fetched successfully",
        user: req.user.username,
        students
    });
});

// =========================================
// ADD NEW STUDENT - MANUAL ID
// =========================================

app.post("/api/students", verifyToken, (req, res) => {
    try {
        const { id, name, course, photo } = req.body;

        // Validate Student ID
        const newId = Number(id);

        if (
            id === undefined ||
            id === null ||
            !isValidStudentId(newId)
        ) {
            return res.status(400).json({
                message: "Please enter a valid positive Student ID."
            });
        }

        // Validate name and course
        if (
            typeof name !== "string" ||
            typeof course !== "string" ||
            !name.trim() ||
            !course.trim()
        ) {
            return res.status(400).json({
                message: "Student name and course are required."
            });
        }

        // Validate photo
        if (!isValidPhoto(photo)) {
            return res.status(400).json({
                message: "Invalid student photo."
            });
        }

        if (isPhotoTooLarge(photo)) {
            return res.status(413).json({
                message: "Student photo is too large. Maximum allowed size is 5 MB."
            });
        }

        const trimmedName = name.trim();
        const trimmedCourse = course.trim();

        // Check duplicate ID
        if (isDuplicateId(newId)) {
            return res.status(409).json({
                message: "Student ID already exists. Please enter another ID."
            });
        }

        // Check duplicate name and course
        if (isDuplicateStudent(trimmedName, trimmedCourse)) {
            return res.status(409).json({
                message: "A student with this name and course already exists."
            });
        }

        // Create student using manually entered ID
        const newStudent = {
            id: newId,
            name: trimmedName,
            course: trimmedCourse,
            photo: photo || ""
        };

        students.push(newStudent);

        return res.status(201).json({
            message: "Student added successfully!",
            student: newStudent
        });

    } catch (error) {
        console.error("Add student error:", error);

        return res.status(500).json({
            message: "Unable to add student."
        });
    }
});

// =========================================
// UPDATE STUDENT INCLUDING STUDENT ID
// =========================================

app.put("/api/students/:id", verifyToken, (req, res) => {
    try {
        // Existing ID from URL
        const originalId = Number(req.params.id);

        // Updated ID from frontend
        const { id, name, course, photo } = req.body;

        if (!isValidStudentId(originalId)) {
            return res.status(400).json({
                message: "Invalid existing Student ID."
            });
        }

        // Find existing student
        const student = students.find(
            s => s.id === originalId
        );

        if (!student) {
            return res.status(404).json({
                message: "Student not found."
            });
        }

        // Validate new ID
        if (
            id === undefined ||
            id === null ||
            !isValidStudentId(Number(id))
        ) {
            return res.status(400).json({
                message: "Please enter a valid Student ID."
            });
        }

        const newId = Number(id);

        // Validate name and course
        if (
            typeof name !== "string" ||
            typeof course !== "string" ||
            !name.trim() ||
            !course.trim()
        ) {
            return res.status(400).json({
                message: "Valid student name and course are required."
            });
        }

        // Validate photo
        if (!isValidPhoto(photo)) {
            return res.status(400).json({
                message: "Invalid student photo."
            });
        }

        if (isPhotoTooLarge(photo)) {
            return res.status(413).json({
                message: "Student photo is too large. Maximum allowed size is 5 MB."
            });
        }

        const trimmedName = name.trim();
        const trimmedCourse = course.trim();

        // Check duplicate ID
        if (isDuplicateId(newId, originalId)) {
            return res.status(409).json({
                message: "This Student ID is already assigned to another student."
            });
        }

        // Check duplicate name and course
        if (
            isDuplicateStudent(
                trimmedName,
                trimmedCourse,
                originalId
            )
        ) {
            return res.status(409).json({
                message: "Another student with this name and course already exists."
            });
        }

        // Update student
        student.id = newId;
        student.name = trimmedName;
        student.course = trimmedCourse;

        // Update photo only when supplied
        if (photo !== undefined) {
            student.photo = photo;
        }

        return res.status(200).json({
            message: "Student ID and details updated successfully!",
            student
        });

    } catch (error) {
        console.error("Update student error:", error);

        return res.status(500).json({
            message: "Unable to update student."
        });
    }
});

// =========================================
// DELETE STUDENT
// =========================================

app.delete("/api/students/:id", verifyToken, (req, res) => {
    try {
        const studentId = Number(req.params.id);

        if (!isValidStudentId(studentId)) {
            return res.status(400).json({
                message: "Invalid Student ID."
            });
        }

        const studentIndex = students.findIndex(
            s => s.id === studentId
        );

        if (studentIndex === -1) {
            return res.status(404).json({
                message: "Student not found."
            });
        }

        const deletedStudent = students.splice(studentIndex, 1)[0];

        return res.status(200).json({
            message: "Student deleted successfully!",
            student: deletedStudent
        });

    } catch (error) {
        console.error("Delete student error:", error);

        return res.status(500).json({
            message: "Unable to delete student."
        });
    }
});

// =========================================
// ERROR HANDLER
// =========================================

app.use((err, req, res, next) => {
    console.error("Server error:", err.message);

    if (err.type === "entity.too.large") {
        return res.status(413).json({
            message: "Request is too large. Please use a smaller photo."
        });
    }

    return res.status(500).json({
        message: "Internal server error."
    });
});

// =========================================
// START SERVER
// =========================================

const PORT = process.env.PORT || 5000;

initializeUser()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
            console.log("Manual Student ID entry enabled.");
        });
    })
    .catch(error => {
        console.error("Failed to initialize server:", error);
        process.exit(1);
    });
