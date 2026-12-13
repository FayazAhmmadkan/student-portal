// ===================================
// 1. INITIAL DASHBOARD
// ===================================

let schoolName = "EduPortal";

// Sample data used by the dashboard widgets.
const dashboardStats = {
    students: 1250,
    teachers: 85,
    classes: 32,
    revenue: 284500
};

// Kept mutable: it increases when a student is registered.
let totalStudents = dashboardStats.students;
let totalTeachers = dashboardStats.teachers;


// ===================================
// 2. SMALL UTILITIES
// ===================================

function formatNumber(value, decimals) {
    const digits = typeof decimals === "number" ? decimals : 0;

    return Number(value).toLocaleString("en-US", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits
    });
}

let toastTimer = null;

function showToast(message) {
    const toast = document.getElementById("toast");

    if (!toast) {
        return;
    }

    toast.textContent = message;
    toast.classList.add("is-visible");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
        toast.classList.remove("is-visible");
    }, 2800);
}

function prefersReducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function toDateInputValue(date) {
    const offset = date.getTimezoneOffset();
    const local = new Date(date.getTime() - offset * 60000);

    return local.toISOString().slice(0, 10);
}


// ===================================
// 3. DASHBOARD COUNTERS & HEADER
// ===================================

function animateCount(element, target, options) {
    const settings = options || {};
    const prefix = settings.prefix || "";
    const suffix = settings.suffix || "";
    const duration = 900;

    if (!element) {
        return;
    }

    if (prefersReducedMotion()) {
        element.textContent = prefix + formatNumber(target) + suffix;
        return;
    }

    const startTime = performance.now();

    function frame(now) {
        const progress = Math.min((now - startTime) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);

        element.textContent = prefix + formatNumber(target * eased) + suffix;

        if (progress < 1) {
            requestAnimationFrame(frame);
        } else {
            element.textContent = prefix + formatNumber(target) + suffix;
        }
    }

    requestAnimationFrame(frame);
}

function renderStudentCount() {
    const element = document.getElementById("studentCount");

    if (element) {
        element.textContent = formatNumber(totalStudents);
    }
}

function initStats() {
    animateCount(document.getElementById("studentCount"), totalStudents);
    animateCount(document.getElementById("teacherCount"), dashboardStats.teachers);
    animateCount(document.getElementById("classCount"), dashboardStats.classes);
    animateCount(document.getElementById("revenueValue"), dashboardStats.revenue, { prefix: "$" });
}

function renderTodayDate() {
    const element = document.getElementById("todayDate");

    if (!element) {
        return;
    }

    const today = new Date().toLocaleDateString("en-US", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    });

    element.textContent = "· " + today;
}


// ===================================
// 4. CHART THEME HELPERS
// ===================================

// Canvas cannot read CSS variables, so the palette is resolved on every draw.
function chartTheme() {
    const styles = getComputedStyle(document.documentElement);

    function read(name, fallback) {
        const value = styles.getPropertyValue(name).trim();
        return value || fallback;
    }

    return {
        grid: read("--chart-grid", "#eef2f8"),
        text: read("--chart-text", "#94a3b8"),
        line: read("--chart-line", "#2563eb"),
        target: read("--chart-target", "#93c5fd"),
        track: read("--track", "#eef2f8"),
        collected: read("--fee-collected", "#2563eb"),
        outstanding: read("--fee-outstanding", "#bfdbfe")
    };
}


// ===================================
// 5. STUDENT ENROLLMENT CHART
// ===================================

const enrollmentSeries = {
    year: {
        labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
        values: [48, 62, 55, 71, 78, 74, 92, 98, 89, 106, 101, 118],
        target: [55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110]
    },
    term: {
        labels: ["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8", "W9", "W10", "W11", "W12"],
        values: [14, 22, 17, 26, 31, 24, 29, 34, 27, 36, 32, 38],
        target: [18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40]
    }
};

const enrollmentState = {
    range: "year",
    progress: 1,
    hover: -1
};

let enrollmentLayout = null;

function smoothPath(context, points) {
    context.moveTo(points[0].x, points[0].y);

    for (let index = 0; index < points.length - 1; index++) {
        const previous = points[index - 1] || points[index];
        const current = points[index];
        const next = points[index + 1];
        const afterNext = points[index + 2] || next;

        const control1X = current.x + (next.x - previous.x) / 6;
        const control1Y = current.y + (next.y - previous.y) / 6;
        const control2X = next.x - (afterNext.x - current.x) / 6;
        const control2Y = next.y - (afterNext.y - current.y) / 6;

        context.bezierCurveTo(control1X, control1Y, control2X, control2Y, next.x, next.y);
    }
}

function drawEnrollmentChart() {
    const wrap = document.getElementById("enrollmentWrap");
    const canvas = document.getElementById("enrollmentChart");

    if (!wrap || !canvas) {
        return;
    }

    const width = wrap.clientWidth;
    const height = wrap.clientHeight;

    if (!width || !height) {
        return;
    }

    const context = canvas.getContext("2d");
    const ratio = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);

    const theme = chartTheme();
    const data = enrollmentSeries[enrollmentState.range];
    const padding = { top: 18, right: 14, bottom: 30, left: 38 };
    const plotWidth = width - padding.left - padding.right;
    const plotHeight = height - padding.top - padding.bottom;
    const baseline = padding.top + plotHeight;

    const peak = Math.max.apply(null, data.values.concat(data.target));
    const stepValue = Math.max(10, Math.ceil(peak / 4 / 10) * 10);
    const maxValue = stepValue * 4;

    const xFor = function (index) {
        return padding.left + (plotWidth * index) / Math.max(data.values.length - 1, 1);
    };

    const yFor = function (value) {
        return baseline - (value / maxValue) * plotHeight;
    };

    // Horizontal grid + Y axis labels
    context.font = '11px "Segoe UI", system-ui, sans-serif';
    context.textAlign = "right";
    context.textBaseline = "middle";
    context.lineWidth = 1;

    for (let tick = 0; tick <= 4; tick++) {
        const value = maxValue - stepValue * tick;
        const y = yFor(value);

        context.beginPath();
        context.setLineDash([4, 6]);
        context.strokeStyle = theme.grid;
        context.moveTo(padding.left, y);
        context.lineTo(padding.left + plotWidth, y);
        context.stroke();

        context.fillStyle = theme.text;
        context.fillText(String(value), padding.left - 10, y);
    }

    context.setLineDash([]);

    // X axis labels
    context.textAlign = "center";
    context.textBaseline = "top";
    context.fillStyle = theme.text;

    const labelSpacing = plotWidth / Math.max(data.values.length - 1, 1);
    const labelEvery = labelSpacing < 30 ? 2 : 1;

    data.labels.forEach(function (label, index) {
        if (index % labelEvery !== 0 && index !== data.labels.length - 1) {
            return;
        }

        context.fillText(label, xFor(index), baseline + 11);
    });

    // Geometry for both series (animated from the baseline)
    const points = data.values.map(function (value, index) {
        const finalY = yFor(value);

        return {
            x: xFor(index),
            y: baseline - (baseline - finalY) * enrollmentState.progress
        };
    });

    const targetPoints = data.target.map(function (value, index) {
        const finalY = yFor(value);

        return {
            x: xFor(index),
            y: baseline - (baseline - finalY) * enrollmentState.progress
        };
    });

    // Area under the admissions line
    const gradient = context.createLinearGradient(0, padding.top, 0, baseline);
    gradient.addColorStop(0, "rgba(37, 99, 235, 0.26)");
    gradient.addColorStop(1, "rgba(37, 99, 235, 0)");

    context.beginPath();
    smoothPath(context, points);
    context.lineTo(points[points.length - 1].x, baseline);
    context.lineTo(points[0].x, baseline);
    context.closePath();
    context.fillStyle = gradient;
    context.fill();

    // Target line
    context.beginPath();
    smoothPath(context, targetPoints);
    context.setLineDash([6, 6]);
    context.strokeStyle = theme.target;
    context.lineWidth = 2;
    context.stroke();
    context.setLineDash([]);

    // Admissions line
    context.beginPath();
    smoothPath(context, points);
    context.strokeStyle = theme.line;
    context.lineWidth = 2.6;
    context.lineJoin = "round";
    context.lineCap = "round";
    context.stroke();

    // Data points
    points.forEach(function (point, index) {
        const isHovered = index === enrollmentState.hover;

        context.beginPath();
        context.arc(point.x, point.y, isHovered ? 6 : 3.6, 0, Math.PI * 2);
        context.fillStyle = "#ffffff";
        context.fill();
        context.lineWidth = isHovered ? 3 : 2.2;
        context.strokeStyle = theme.line;
        context.stroke();
    });

    // Hover guide line
    if (enrollmentState.hover > -1 && points[enrollmentState.hover]) {
        const hovered = points[enrollmentState.hover];

        context.beginPath();
        context.setLineDash([4, 4]);
        context.strokeStyle = theme.target;
        context.lineWidth = 1.5;
        context.moveTo(hovered.x, padding.top);
        context.lineTo(hovered.x, baseline);
        context.stroke();
        context.setLineDash([]);
    }

    enrollmentLayout = {
        points: points,
        baseline: baseline,
        padding: padding
    };
}

function updateEnrollmentTooltip(index, mouseX) {
    const tooltip = document.getElementById("enrollmentTooltip");
    const wrap = document.getElementById("enrollmentWrap");

    if (!tooltip || !wrap || !enrollmentLayout) {
        return;
    }

    if (index < 0 || !enrollmentLayout.points[index]) {
        tooltip.classList.remove("is-visible");
        return;
    }

    const data = enrollmentSeries[enrollmentState.range];
    const point = enrollmentLayout.points[index];
    const maxLeft = wrap.clientWidth - 60;

    tooltip.textContent = data.labels[index] + " — " + data.values[index] +
        " admissions (target " + data.target[index] + ")";
    tooltip.style.left = Math.min(Math.max(mouseX, 60), maxLeft) + "px";
    tooltip.style.top = point.y + "px";
    tooltip.classList.add("is-visible");
}

function handleEnrollmentHover(event) {
    if (!enrollmentLayout) {
        return;
    }

    const canvas = document.getElementById("enrollmentChart");

    if (!canvas) {
        return;
    }

    const rect = canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;

    let nearest = -1;
    let smallestDistance = 44;

    enrollmentLayout.points.forEach(function (point, index) {
        const distance = Math.abs(point.x - mouseX);

        if (distance < smallestDistance) {
            smallestDistance = distance;
            nearest = index;
        }
    });

    if (nearest !== enrollmentState.hover) {
        enrollmentState.hover = nearest;
        drawEnrollmentChart();
    }

    updateEnrollmentTooltip(nearest, mouseX);
}

function clearEnrollmentHover() {
    const tooltip = document.getElementById("enrollmentTooltip");

    if (enrollmentState.hover === -1) {
        return;
    }

    enrollmentState.hover = -1;
    drawEnrollmentChart();

    if (tooltip) {
        tooltip.classList.remove("is-visible");
    }
}

function animateEnrollmentChart() {
    if (prefersReducedMotion()) {
        enrollmentState.progress = 1;
        drawEnrollmentChart();
        return;
    }

    const duration = 850;
    const startTime = performance.now();

    function frame(now) {
        const progress = Math.min((now - startTime) / duration, 1);

        enrollmentState.progress = 1 - Math.pow(1 - progress, 3);
        drawEnrollmentChart();

        if (progress < 1) {
            requestAnimationFrame(frame);
        }
    }

    requestAnimationFrame(frame);
}

function initEnrollmentChart() {
    const wrap = document.getElementById("enrollmentWrap");
    const canvas = document.getElementById("enrollmentChart");
    const toggleButtons = document.querySelectorAll(".seg-btn");

    if (!wrap || !canvas) {
        return;
    }

    canvas.addEventListener("mousemove", handleEnrollmentHover);
    canvas.addEventListener("mouseleave", clearEnrollmentHover);

    toggleButtons.forEach(function (button) {
        button.addEventListener("click", function () {
            toggleButtons.forEach(function (item) {
                item.classList.remove("is-active");
            });

            button.classList.add("is-active");
            enrollmentState.range = button.dataset.range || "year";
            enrollmentState.hover = -1;

            const tooltip = document.getElementById("enrollmentTooltip");

            if (tooltip) {
                tooltip.classList.remove("is-visible");
            }

            animateEnrollmentChart();
        });
    });

    if (window.ResizeObserver) {
        const observer = new ResizeObserver(function () {
            drawEnrollmentChart();
        });

        observer.observe(wrap);
    }

    window.addEventListener("resize", drawEnrollmentChart);

    animateEnrollmentChart();
}


// ===================================
// 5. ATTENDANCE DONUT CHART
// ===================================

const attendanceSplit = [
    { label: "Present", value: 1177, color: "#2563eb" },
    { label: "Late", value: 58, color: "#38bdf8" },
    { label: "Absent", value: 12, color: "#f87171" }
];

let donutProgress = 1;

function drawAttendanceChart(progress) {
    const canvas = document.getElementById("attendanceChart");

    if (!canvas) {
        return;
    }

    const wrap = canvas.parentElement;
    const size = Math.min(wrap.clientWidth, wrap.clientHeight);

    if (!size) {
        return;
    }

    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const context = canvas.getContext("2d");
    const theme = chartTheme();

    canvas.width = Math.round(size * ratio);
    canvas.height = Math.round(size * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, size, size);

    const total = attendanceSplit.reduce(function (sum, item) {
        return sum + item.value;
    }, 0);

    const center = size / 2;
    const lineWidth = Math.max(size * 0.12, 16);
    const radius = center - lineWidth / 2 - 3;
    const amount = typeof progress === "number" ? progress : donutProgress;

    // Background track
    context.beginPath();
    context.arc(center, center, radius, 0, Math.PI * 2);
    context.strokeStyle = theme.track;
    context.lineWidth = lineWidth;
    context.stroke();

    let angle = -Math.PI / 2;

    attendanceSplit.forEach(function (item) {
        const sweep = (item.value / total) * Math.PI * 2;
        const from = angle;
        const to = angle + sweep;
        const gap = Math.min(0.03, sweep * 0.22);

        angle = to;

        const start = from + gap;
        const end = from + (to - from) * amount - gap;

        if (end <= start) {
            return;
        }

        context.beginPath();
        context.arc(center, center, radius, start, end);
        context.strokeStyle = item.color;
        context.lineWidth = lineWidth;
        context.lineCap = "round";
        context.stroke();
    });
}

function animateAttendanceChart() {
    if (prefersReducedMotion()) {
        donutProgress = 1;
        drawAttendanceChart(1);
        return;
    }

    const duration = 900;
    const startTime = performance.now();

    function frame(now) {
        const progress = Math.min((now - startTime) / duration, 1);

        donutProgress = 1 - Math.pow(1 - progress, 3);
        drawAttendanceChart(donutProgress);

        if (progress < 1) {
            requestAnimationFrame(frame);
        }
    }

    requestAnimationFrame(frame);
}

function initAttendanceChart() {
    const canvas = document.getElementById("attendanceChart");

    if (!canvas) {
        return;
    }

    if (window.ResizeObserver) {
        const observer = new ResizeObserver(function () {
            drawAttendanceChart();
        });

        observer.observe(canvas.parentElement);
    }

    window.addEventListener("resize", function () {
        drawAttendanceChart();
    });

    animateAttendanceChart();
}

function initCharts() {
    initEnrollmentChart();
    initAttendanceChart();
    initFeeChart();
}


// ===================================
// 6. NAVIGATION & TOP BAR
// ===================================

function initNavigation() {
    const sidebar = document.getElementById("sidebar");
    const overlay = document.getElementById("sidebarOverlay");
    const menuButton = document.getElementById("menuBtn");
    const closeButton = document.getElementById("sidebarClose");

    if (!sidebar || !overlay) {
        return;
    }

    function isMobile() {
        return window.matchMedia("(max-width: 1024px)").matches;
    }

    function openSidebar() {
        sidebar.classList.add("is-open");
        overlay.classList.add("is-visible");
        document.body.classList.add("nav-open");
    }

    function closeSidebar() {
        sidebar.classList.remove("is-open");
        overlay.classList.remove("is-visible");
        document.body.classList.remove("nav-open");
    }

    if (menuButton) {
        menuButton.addEventListener("click", openSidebar);
    }

    if (closeButton) {
        closeButton.addEventListener("click", closeSidebar);
    }

    overlay.addEventListener("click", closeSidebar);

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
            closeSidebar();
        }
    });

    window.addEventListener("resize", function () {
        if (!isMobile()) {
            closeSidebar();
        }
    });

    const links = document.querySelectorAll(".sidebar .nav-link");

    links.forEach(function (link) {
        link.addEventListener("click", function (event) {
            const href = link.getAttribute("href") || "";

            if (href === "#logout") {
                event.preventDefault();
                signOut();
                return;
            }

            if (href === "#") {
                event.preventDefault();
                return;
            }

            if (href.charAt(0) !== "#") {
                return;
            }

            let target = null;

            try {
                target = document.querySelector(href);
            } catch (error) {
                target = null;
            }

            document.querySelectorAll(".sidebar-nav .nav-link").forEach(function (item) {
                item.classList.remove("active");
            });

            if (link.closest(".sidebar-nav")) {
                link.classList.add("active");
            }

            const labelElement = link.querySelector("span");
            const label = labelElement ? labelElement.textContent.trim() : "Dashboard";

            if (!target) {
                event.preventDefault();
                showToast(label + " is not part of this demo yet. The dashboard is the live screen.");
            } else {
                const crumb = document.querySelector(".crumb-current");

                if (crumb) {
                    crumb.textContent = label;
                }
            }

            if (isMobile()) {
                closeSidebar();
            }
        });
    });
}

function initTopbar() {
    const exportButton = document.getElementById("exportBtn");
    const recentExportButton = document.getElementById("recentExportBtn");
    const globalSearch = document.getElementById("globalSearch");
    const notificationButton = document.getElementById("notificationsBtn");
    const messageButton = document.getElementById("messagesBtn");

    if (exportButton) {
        exportButton.addEventListener("click", function () {
            showToast("Report export is a preview in this demo build.");
        });
    }

    if (recentExportButton) {
        recentExportButton.addEventListener("click", function () {
            showToast("Recent students export is a preview in this demo build.");
        });
    }

    if (notificationButton) {
        notificationButton.addEventListener("click", function () {
            showToast("3 new notifications: fee reminder, exam schedule and a new admission.");
        });
    }

    if (messageButton) {
        messageButton.addEventListener("click", function () {
            showToast("You have 2 unread messages from the accounts office.");
        });
    }

    if (globalSearch) {
        globalSearch.addEventListener("keydown", function (event) {
            if (event.key !== "Enter") {
                return;
            }

            const query = globalSearch.value.trim();

            if (query === "") {
                return;
            }

            showToast('Showing student records for "' + query + '".');

            const searchInput = document.getElementById("searchStudent");
            const records = document.getElementById("students");

            if (searchInput) {
                searchInput.value = query;
                searchStudent();
            }

            if (records) {
                records.scrollIntoView({ behavior: "smooth", block: "start" });
            }
        });
    }
}


// ===================================
// 6.1 STUDENT STORAGE
// ===================================

// The table is the single view of the roster; storage mirrors it after every change.
const STUDENT_KEY = "eduportal-students";

function readStudentRows() {
    const body = document.getElementById("studentList");

    if (!body) {
        return [];
    }

    return Array.prototype.filter.call(body.rows, function (row) {
        return !row.classList.contains("empty-row");
    }).map(function (row) {
        const cells = row.cells;

        return {
            id: cells[0] ? cells[0].textContent.trim() : "",
            name: cells[1] ? cells[1].textContent.trim() : "",
            studentClass: cells[2] ? cells[2].textContent.trim() : "",
            status: cells[5] ? cells[5].textContent.trim() : "Active",
            father: row.dataset.father || "",
            dob: row.dataset.dob || "",
            gender: row.dataset.gender || "",
            contact: row.dataset.contact || ""
        };
    });
}

function saveStudents() {
    try {
        localStorage.setItem(STUDENT_KEY, JSON.stringify({
            total: totalStudents,
            students: readStudentRows()
        }));
    } catch (error) {
        // Private browsing and a full quota both fail here; the demo keeps working.
        console.warn("Student roster could not be saved.", error);
    }
}

function loadStudents() {
    const body = document.getElementById("studentList");

    if (!body) {
        return;
    }

    let stored = null;

    try {
        stored = JSON.parse(localStorage.getItem(STUDENT_KEY) || "null");
    } catch (error) {
        stored = null;
    }

    // Accept the current object shape as well as a bare array from older visits.
    const students = Array.isArray(stored)
        ? stored
        : stored && Array.isArray(stored.students) ? stored.students : null;

    // First visit: the rows already in the markup are the starting roster.
    if (!students) {
        saveStudents();
        return;
    }

    if (stored && typeof stored.total === "number") {
        totalStudents = stored.total;
    }

    body.innerHTML = "";

    students.forEach(function (student) {
        buildStudentRow(student);
    });

    renderStudentCount();

    if (students.length === 0) {
        toggleEmptyRow("No students yet. Use Register student to add the first one.");
    }
}

// Deletions leave gaps, so IDs are derived from the highest existing number.
function nextStudentId() {
    let highest = 0;

    document.querySelectorAll("#studentList tr").forEach(function (row) {
        const match = /^ST(\d+)$/.exec(row.cells[0] ? row.cells[0].textContent.trim() : "");

        if (match) {
            highest = Math.max(highest, Number(match[1]));
        }
    });

    return "ST" + String(highest + 1).padStart(3, "0");
}

function toggleEmptyRow(message) {
    const body = document.getElementById("studentList");

    if (!body) {
        return;
    }

    let row = body.querySelector(".empty-row");

    if (message === "") {
        if (row) {
            row.remove();
        }

        return;
    }

    if (!row) {
        row = body.insertRow();
        row.className = "empty-row";
        row.insertCell(0).colSpan = 8;
    }

    row.cells[0].textContent = message;
}


// ===================================
// 7. ADD NEW STUDENT
// ===================================

function RegisterStudent() {

    let studentName = prompt("Enter Student Name:");

    if (studentName === null || studentName.trim() === "") {
        showToast("Please enter a valid student name.");
        return;
    }

    buildStudentRow({
        id: nextStudentId(),
        name: studentName.trim(),
        studentClass: "Class 9",
        attendance: "0%"
    });

    totalStudents++;
    renderStudentCount();

    updateAttendanceSummary();
    saveStudents();

    showToast(studentName.trim() + " was added to Class 9.");
}


// ===================================
// 8. SEARCH STUDENT
// ===================================

function searchStudent() {

    let input = document.getElementById("searchStudent");
    let body = document.getElementById("studentList");

    if (!input || !body) {
        return;
    }

    let filter = input.value.trim().toLowerCase();
    let matches = 0;

    Array.prototype.forEach.call(body.rows, function (row) {

        if (row.classList.contains("empty-row")) {
            return;
        }

        // Search the ID, the name and the class, not just the name.
        let haystack = [
            row.cells[0] ? row.cells[0].textContent : "",
            row.cells[1] ? row.cells[1].textContent : "",
            row.cells[2] ? row.cells[2].textContent : ""
        ].join(" ").toLowerCase();

        let isMatch = filter === "" || haystack.includes(filter);

        row.style.display = isMatch ? "" : "none";

        if (isMatch) {
            matches++;
        }
    });

    if (matches === 0) {
        toggleEmptyRow('No students match "' + input.value.trim() + '".');
    } else {
        toggleEmptyRow("");
    }
}


// ===================================
// 9. DELETE STUDENT
// ===================================

function deleteStudent(button) {

    if (!requirePermission("student.delete", "Only the administrator can delete students.")) {
        return;
    }

    let row = button.closest("tr");
    let studentName = row.cells[1] ? row.cells[1].textContent.trim() : "this student";

    let confirmDelete = confirm(
        "Delete " + studentName + "? This cannot be undone."
    );

    if (!confirmDelete) {
        return;
    }

    row.remove();

    totalStudents = Math.max(0, totalStudents - 1);
    renderStudentCount();

    updateAttendanceSummary();
    saveStudents();

    if (document.querySelectorAll("#studentList tr:not(.empty-row)").length === 0) {
        toggleEmptyRow("No students yet. Use Register student to add the first one.");
    }

    refreshRosterModules();

    showToast(studentName + " was deleted.");
}

let editingRow = null;

// Open Edit Popup
function editStudent(button) {

    editingRow = button.closest("tr");

    let studentName = editingRow.cells[1].textContent;
    let studentClass = editingRow.cells[2].textContent;

    document.getElementById("editName").value = studentName;

    let classSelect = document.getElementById("editClass");

    ensureSelectOption(classSelect, studentClass);
    classSelect.value = studentClass;

    document.getElementById("editModal").style.display = "flex";
}

function ensureSelectOption(select, value) {
    if (!select || !value) {
        return;
    }

    for (let i = 0; i < select.options.length; i++) {
        if (select.options[i].value === value) {
            return;
        }
    }

    let option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
}

// Save Student Changes
function saveStudentChanges() {

    if (!requirePermission("student.edit")) {
        return;
    }

    let newName = document.getElementById("editName").value.trim();
    let newClass = document.getElementById("editClass").value;

    if (newName === "") {
        showToast("Please enter a student name.");
        return;
    }

    if (editingRow !== null) {

        editingRow.cells[1].textContent = newName;
        editingRow.cells[2].textContent = newClass;

        saveStudents();

        refreshRosterModules();

        showToast("Student details updated.");

        closeEditModal();
    }
}

// Close Edit Popup
function closeEditModal() {

    document.getElementById("editModal").style.display = "none";

    editingRow = null;
}

// Open Registration Form
function openRegistrationForm() {
    if (!requirePermission("student.add", "Your account cannot add students.")) {
        return;
    }

    clearFieldErrors();
    document.getElementById("registrationModal").style.display = "flex";

    const firstField = document.getElementById("studentName");

    if (firstField) {
        firstField.focus();
    }
}

// Close Registration Form
function closeRegistrationForm() {
    document.getElementById("registrationModal").style.display = "none";
}

const REGISTRATION_FIELDS = [
    "studentName",
    "fatherName",
    "dob",
    "gender",
    "studentClass",
    "contactNumber"
];

// Names may contain letters, spaces, dots, hyphens and apostrophes only.
const NAME_PATTERN = /^[A-Za-z][A-Za-z.\s'-]*$/;

function setFieldError(fieldID, message) {
    const field = document.getElementById(fieldID);
    const slot = document.getElementById(fieldID + "Error");

    if (field) {
        field.classList.toggle("is-invalid", Boolean(message));
        field.setAttribute("aria-invalid", message ? "true" : "false");
    }

    if (slot) {
        slot.textContent = message || "";
    }

    return Boolean(message);
}

function clearFieldErrors() {
    REGISTRATION_FIELDS.forEach(function (fieldID) {
        setFieldError(fieldID, "");
    });
}

function validateRegistration() {
    const name = document.getElementById("studentName").value.trim();
    const father = document.getElementById("fatherName").value.trim();
    const dob = document.getElementById("dob").value;
    const gender = document.getElementById("gender").value;
    const studentClass = document.getElementById("studentClass").value;
    const contact = document.getElementById("contactNumber").value.trim();

    let firstInvalid = null;

    function check(fieldID, isValid, message) {
        if (setFieldError(fieldID, isValid ? "" : message) && !firstInvalid) {
            firstInvalid = document.getElementById(fieldID);
        }
    }

    check(
        "studentName",
        name.length >= 3 && NAME_PATTERN.test(name),
        name === "" ? "Enter the student's full name." : "Use at least 3 letters, no numbers."
    );

    check(
        "fatherName",
        father.length >= 3 && NAME_PATTERN.test(father),
        father === "" ? "Enter the father's name." : "Use at least 3 letters, no numbers."
    );

    let dobValid = false;
    let dobMessage = "Choose the date of birth.";

    if (dob !== "") {
        const born = new Date(dob);
        const age = (Date.now() - born.getTime()) / 31557600000;

        if (Number.isNaN(born.getTime())) {
            dobMessage = "That date is not valid.";
        } else if (born.getTime() > Date.now()) {
            dobMessage = "Date of birth cannot be in the future.";
        } else if (age < 3) {
            dobMessage = "Students must be at least 3 years old.";
        } else if (age > 100) {
            dobMessage = "Please check the year of birth.";
        } else {
            dobValid = true;
        }
    }

    check("dob", dobValid, dobMessage);
    check("gender", gender !== "", "Select a gender.");
    check("studentClass", studentClass !== "", "Select a class.");

    check(
        "contactNumber",
        /^\+?\d{10,15}$/.test(contact.replace(/[\s-]/g, "")),
        contact === "" ? "Enter a contact number." : "Use 10 to 15 digits."
    );

    if (firstInvalid) {
        firstInvalid.focus();
    }

    return {
        valid: firstInvalid === null,
        values: {
            name: name,
            father: father,
            dob: dob,
            gender: gender,
            studentClass: studentClass,
            contact: contact
        }
    };
}

function clearRegistrationForm() {
    REGISTRATION_FIELDS.forEach(function (fieldID) {
        const field = document.getElementById(fieldID);

        if (field) {
            field.value = "";
        }
    });

    clearFieldErrors();
}

// Clears a field's message as soon as the visitor edits it.
function initStudentForm() {
    REGISTRATION_FIELDS.forEach(function (fieldID) {
        const field = document.getElementById(fieldID);

        if (!field) {
            return;
        }

        const handler = function () {
            setFieldError(fieldID, "");
        };

        field.addEventListener("input", handler);
        field.addEventListener("change", handler);
    });

    const dob = document.getElementById("dob");

    if (dob) {
        dob.max = toDateInputValue(new Date());
    }
}

// Register New Student
function saveRegisteredStudent() {

    if (!requirePermission("student.add")) {
        return;
    }

    const result = validateRegistration();

    if (!result.valid) {
        showToast("Please correct the highlighted fields.");
        return;
    }

    buildStudentRow({
        id: nextStudentId(),
        name: result.values.name,
        studentClass: result.values.studentClass,
        father: result.values.father,
        dob: result.values.dob,
        gender: result.values.gender,
        contact: result.values.contact
    });

    // Update Student Count
    totalStudents++;
    renderStudentCount();

    closeRegistrationForm();
    clearRegistrationForm();

    updateAttendanceSummary();
    saveStudents();

    refreshRosterModules();

    // A leftover filter would hide the student that was just created.
    const searchInput = document.getElementById("searchStudent");

    if (searchInput && searchInput.value !== "") {
        searchInput.value = "";
        searchStudent();
    }

    showToast(result.values.name + " was registered in " + result.values.studentClass + ".");
}

// Builds a complete 8-column row so the table stays aligned.
function buildStudentRow(student) {

    let table = document.getElementById("studentList");

    if (!table) {
        return;
    }

    // A restored roster may arrive while the "no students" row is still shown.
    toggleEmptyRow("");

    let row = table.insertRow();

    row.dataset.father = student.father || "";
    row.dataset.dob = student.dob || "";
    row.dataset.gender = student.gender || "";
    row.dataset.contact = student.contact || "";

    row.insertCell(0).textContent = student.id;
    row.insertCell(1).textContent = student.name;
    row.insertCell(2).textContent = student.studentClass;

    // Both attendance columns are derived from the dated register, never stored
    // on the student, so they start blank and the register fills them in.
    row.insertCell(3).textContent = "—";
    row.insertCell(4).textContent = "Not marked";

    let statusCell = row.insertCell(5);
    let status = document.createElement("span");
    status.className = "status present";
    status.textContent = student.status || "Active";
    statusCell.appendChild(status);

    let actionCell = row.insertCell(6);
    actionCell.className = "actions";

    let editButton = document.createElement("button");
    editButton.type = "button";
    editButton.textContent = "Edit";
    editButton.className = "edit-btn";
    editButton.onclick = function () {
        editStudent(this);
    };
    editButton.dataset.perm = "student.edit";

    let deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.textContent = "Delete";
    deleteButton.className = "delete-btn";
    deleteButton.onclick = function () {
        deleteStudent(this);
    };
    deleteButton.dataset.perm = "student.delete";

    let profileButton = document.createElement("button");
    profileButton.type = "button";
    profileButton.textContent = "View";
    profileButton.className = "edit-btn";
    profileButton.onclick = function () {
        viewStudentProfile(this);
    };

    actionCell.appendChild(editButton);
    actionCell.appendChild(deleteButton);
    actionCell.appendChild(profileButton);

    let attendanceCell = row.insertCell(7);
    attendanceCell.className = "actions";

    let presentButton = document.createElement("button");
    presentButton.type = "button";
    presentButton.textContent = "Present";
    presentButton.className = "present-btn";
    presentButton.onclick = function () {
        markAttendance(this, "Present");
    };

    let absentButton = document.createElement("button");
    absentButton.type = "button";
    absentButton.textContent = "Absent";
    absentButton.className = "absent-btn";
    absentButton.onclick = function () {
        markAttendance(this, "Absent");
    };

    attendanceCell.appendChild(presentButton);
    attendanceCell.appendChild(absentButton);

    // Rows are built after the first permission pass, so each one re-applies it.
    applyPermissions();

    return row;
}

// View Student Profile
function viewStudentProfile(button) {

    let row = button.closest("tr");

    document.getElementById("profileID").textContent =
        row.cells[0].textContent;

    document.getElementById("profileName").textContent =
        row.cells[1].textContent;

    document.getElementById("profileClass").textContent =
        row.cells[2].textContent;

    document.getElementById("profileStatus").textContent =
        row.cells[5] ? row.cells[5].textContent.trim() : "Active";

    document.getElementById("profileFather").textContent =
        row.dataset.father || "Not available";

    document.getElementById("profileDOB").textContent =
        row.dataset.dob || "Not available";

    document.getElementById("profileGender").textContent =
        row.dataset.gender || "Not available";

    document.getElementById("profileContact").textContent =
        row.dataset.contact || "Not available";

    document.getElementById("profileModal").style.display = "flex";
}

// Close Student Profile
function closeProfile() {

    document.getElementById("profileModal").style.display = "none";

}

// Mark Student Attendance
function markAttendance(button, attendanceStatus) {

    if (!requirePermission("attendance.mark")) {
        return;
    }

    const row = button.closest("tr");

    if (!row || !row.cells[0]) {
        return;
    }

    const studentID = row.cells[0].textContent.trim();

    // The mark belongs to the date chosen in the attendance header.
    setAttendanceMark(studentID, attendanceStatus);

    if (row.cells[3]) {
        row.cells[3].textContent = attendancePercentFor(studentID);
    }

    if (row.cells[4]) {
        row.cells[4].textContent = attendanceStatus;
    }

    // Highlight selected button
    Array.prototype.forEach.call(button.parentElement.querySelectorAll("button"), function (btn) {
        btn.classList.remove("is-selected");
    });

    button.classList.add("is-selected");

    updateAttendanceSummary();
}

// Update Attendance Summary
function updateAttendanceSummary() {

    let studentRows = document.querySelectorAll("#studentList tr");

    let total = 0;
    let present = 0;
    let absent = 0;

    studentRows.forEach(function (row) {

        // The "no students" placeholder is not a student.
        if (row.classList.contains("empty-row")) {
            return;
        }

        total++;

        let todayStatus = row.cells[4] ? row.cells[4].textContent.trim() : "";

        if (todayStatus === "Present") {
            present++;
        }
        else if (todayStatus === "Absent") {
            absent++;
        }

    });

    let totalElement = document.getElementById("attendanceTotal");
    let presentElement = document.getElementById("presentCount");
    let absentElement = document.getElementById("absentCount");

    if (totalElement) {
        totalElement.textContent = total;
    }

    if (presentElement) {
        presentElement.textContent = present;
    }

    if (absentElement) {
        absentElement.textContent = absent;
    }
}

// Attendance register -------------------------------------------------------

// Marks are stored per date: { "2026-12-13": { "ST001": "Present" } }. The roster
// carries no status of its own, so every mark belongs to a specific day.
const ATTENDANCE_KEY = "eduportal-attendance";

function readAttendanceStore() {
    const stored = readStore(ATTENDANCE_KEY, null);

    return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
}

function attendanceDateValue() {
    const field = document.getElementById("attendanceDate");
    const value = field ? field.value : "";

    return value || toDateInputValue(new Date());
}

function marksForDate(date) {
    const day = readAttendanceStore()[date];

    return day && typeof day === "object" ? day : {};
}

function setAttendanceMark(studentID, status) {
    const date = attendanceDateValue();
    const store = readAttendanceStore();
    const day = store[date] || {};

    if (status) {
        day[studentID] = status;
    } else {
        delete day[studentID];
    }

    // A day left with no marks is dropped rather than kept as an empty object.
    if (Object.keys(day).length === 0) {
        delete store[date];
    } else {
        store[date] = day;
    }

    writeStore(ATTENDANCE_KEY, store);
}

// The percentage is derived from every marked day, so it is never stored.
function attendancePercentFor(studentID) {
    const store = readAttendanceStore();
    let present = 0;
    let marked = 0;

    Object.keys(store).forEach(function (date) {
        const status = store[date] ? store[date][studentID] : "";

        if (status === "Present" || status === "Absent") {
            marked++;

            if (status === "Present") {
                present++;
            }
        }
    });

    if (marked === 0) {
        return "—";
    }

    return Math.round((present / marked) * 100) + "%";
}

function renderAttendanceRegister() {
    const marks = marksForDate(attendanceDateValue());

    document.querySelectorAll("#studentList tr").forEach(function (row) {
        if (row.classList.contains("empty-row") || !row.cells[0]) {
            return;
        }

        const studentID = row.cells[0].textContent.trim();
        const status = marks[studentID] || "Not marked";

        if (row.cells[3]) {
            row.cells[3].textContent = attendancePercentFor(studentID);
        }

        if (row.cells[4]) {
            row.cells[4].textContent = status;
        }

        if (row.cells[7]) {
            Array.prototype.forEach.call(row.cells[7].querySelectorAll("button"), function (button) {
                button.classList.toggle("is-selected", button.textContent.trim() === status);
            });
        }
    });

    updateAttendanceSummary();
}

function markAllPresent() {
    if (!requirePermission("attendance.mark")) {
        return;
    }

    const roster = readStudentRows();

    if (roster.length === 0) {
        showToast("There are no students to mark.");
        return;
    }

    const date = attendanceDateValue();
    const store = readAttendanceStore();
    const day = store[date] || {};

    roster.forEach(function (student) {
        day[student.id] = "Present";
    });

    store[date] = day;
    writeStore(ATTENDANCE_KEY, store);

    renderAttendanceRegister();
    showToast(roster.length + " students marked present for " + formatShortDate(date) + ".");
}

function initAttendance() {
    const field = document.getElementById("attendanceDate");

    if (field) {
        if (field.value === "") {
            field.value = toDateInputValue(new Date());
        }

        // Switching date loads that day's register instead of carrying marks over.
        field.addEventListener("change", renderAttendanceRegister);
    }

    const markAllButton = document.getElementById("markAllPresentBtn");

    if (markAllButton) {
        markAllButton.addEventListener("click", markAllPresent);
    }

    renderAttendanceRegister();
}


// ===================================
// 10. THEME SWITCH
// ===================================

const THEME_KEY = "eduportal-theme";

function currentTheme() {
    // Dark is the default, so anything that is not an explicit "light" reads as dark.
    return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;

    const button = document.getElementById("themeToggle");
    const isDark = theme === "dark";

    if (button) {
        button.setAttribute("aria-pressed", String(isDark));
        button.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
    }

    // Canvas colours come from CSS variables, so both charts are repainted.
    drawEnrollmentChart();
    drawAttendanceChart();
    drawFeeChart();
}

function initTheme() {
    const button = document.getElementById("themeToggle");

    applyTheme(currentTheme());

    if (!button) {
        return;
    }

    button.addEventListener("click", function () {
        const next = currentTheme() === "dark" ? "light" : "dark";

        try {
            localStorage.setItem(THEME_KEY, next);
        } catch (error) {
            // Storage can be blocked; the toggle still works for this session.
        }

        applyTheme(next);
    });
}


// ===================================
// 11. COLLAPSIBLE SIDEBAR
// ===================================

const SIDEBAR_KEY = "eduportal-sidebar";

function initSidebarCollapse() {
    const toggle = document.getElementById("sidebarToggle");

    if (!toggle) {
        return;
    }

    let collapsed = false;

    try {
        collapsed = localStorage.getItem(SIDEBAR_KEY) === "collapsed";
    } catch (error) {
        collapsed = false;
    }

    function render() {
        document.body.classList.toggle("sidebar-collapsed", collapsed);

        toggle.setAttribute("aria-expanded", String(!collapsed));
        toggle.setAttribute("aria-label", collapsed ? "Expand sidebar" : "Collapse sidebar");

        // Icon-only mode needs native tooltips to stay usable.
        document.querySelectorAll(".sidebar .nav-link").forEach(function (link) {
            const labelElement = link.querySelector("span");

            if (!labelElement) {
                return;
            }

            if (collapsed) {
                link.setAttribute("title", labelElement.textContent.trim());
            } else {
                link.removeAttribute("title");
            }
        });
    }

    render();

    toggle.addEventListener("click", function () {
        collapsed = !collapsed;

        try {
            localStorage.setItem(SIDEBAR_KEY, collapsed ? "collapsed" : "expanded");
        } catch (error) {
            // Ignore blocked storage.
        }

        render();
    });
}


// ===================================
// 12. QUICK ACTIONS
// ===================================

function initQuickActions() {
    const attendance = document.getElementById("quickAttendance");
    const fee = document.getElementById("quickFee");
    const notice = document.getElementById("quickNotice");
    const details = document.getElementById("classAttendanceBtn");

    if (attendance) {
        attendance.addEventListener("click", function () {
            const section = document.getElementById("attendance");

            if (section) {
                section.scrollIntoView({
                    behavior: prefersReducedMotion() ? "auto" : "smooth",
                    block: "start"
                });
            }

            showToast("Attendance register is open - mark each student below.");
        });
    }

    if (fee) {
        fee.addEventListener("click", function () {
            if (!requirePermission("fee.edit", "Only the administrator can record payments.")) {
                return;
            }

            showToast("Fee collection opens the invoice builder in the full build.");
        });
    }

    if (notice) {
        notice.addEventListener("click", openNoticeForm);
    }

    if (details) {
        details.addEventListener("click", function () {
            showToast("Detailed class reports are not part of this demo yet.");
        });
    }
}


// ===================================
// 13. FEE COLLECTION CHART
// ===================================

const feeSeries = {
    labels: ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    collected: [38, 44, 41, 49, 54, 58],
    outstanding: [9, 6, 11, 5, 7, 4]
};

const feeState = {
    progress: 1
};

function drawRoundedBar(context, x, baseline, width, height, color) {
    if (height <= 0) {
        return;
    }

    const radius = Math.min(width / 2, 5);
    const top = baseline - height;

    context.beginPath();
    context.moveTo(x, baseline);
    context.lineTo(x, top + radius);
    context.quadraticCurveTo(x, top, x + radius, top);
    context.lineTo(x + width - radius, top);
    context.quadraticCurveTo(x + width, top, x + width, top + radius);
    context.lineTo(x + width, baseline);
    context.closePath();
    context.fillStyle = color;
    context.fill();
}

function drawFeeChart() {
    const wrap = document.getElementById("feeWrap");
    const canvas = document.getElementById("feeChart");

    if (!wrap || !canvas) {
        return;
    }

    const width = wrap.clientWidth;
    const height = wrap.clientHeight;

    if (!width || !height) {
        return;
    }

    const theme = chartTheme();
    const context = canvas.getContext("2d");
    const ratio = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);

    const padding = { top: 16, right: 12, bottom: 30, left: 38 };
    const plotWidth = width - padding.left - padding.right;
    const plotHeight = height - padding.top - padding.bottom;
    const baseline = padding.top + plotHeight;

    const peak = Math.max.apply(null, feeSeries.collected.concat(feeSeries.outstanding));
    const stepValue = Math.max(10, Math.ceil(peak / 4 / 10) * 10);
    const maxValue = stepValue * 4;

    const yFor = function (value) {
        return baseline - (value / maxValue) * plotHeight;
    };

    context.font = '11px "Segoe UI", system-ui, sans-serif';
    context.textAlign = "right";
    context.textBaseline = "middle";
    context.lineWidth = 1;

    for (let tick = 0; tick <= 4; tick++) {
        const value = maxValue - stepValue * tick;
        const y = yFor(value);

        context.beginPath();
        context.setLineDash([4, 6]);
        context.strokeStyle = theme.grid;
        context.moveTo(padding.left, y);
        context.lineTo(padding.left + plotWidth, y);
        context.stroke();

        context.fillStyle = theme.text;
        context.fillText(String(value), padding.left - 10, y);
    }

    context.setLineDash([]);

    const groupWidth = plotWidth / feeSeries.labels.length;
    const barWidth = Math.min(16, groupWidth / 3.4);
    const gap = 5;

    feeSeries.labels.forEach(function (label, index) {
        const groupCenter = padding.left + groupWidth * index + groupWidth / 2;
        const collectedHeight = (feeSeries.collected[index] / maxValue) * plotHeight * feeState.progress;
        const outstandingHeight = (feeSeries.outstanding[index] / maxValue) * plotHeight * feeState.progress;

        drawRoundedBar(
            context,
            groupCenter - gap / 2 - barWidth,
            baseline,
            barWidth,
            collectedHeight,
            theme.collected
        );

        drawRoundedBar(
            context,
            groupCenter + gap / 2,
            baseline,
            barWidth,
            outstandingHeight,
            theme.outstanding
        );

        context.fillStyle = theme.text;
        context.textAlign = "center";
        context.textBaseline = "top";
        context.fillText(label, groupCenter, baseline + 11);
    });
}

function animateFeeChart() {
    if (prefersReducedMotion()) {
        feeState.progress = 1;
        drawFeeChart();
        return;
    }

    const duration = 800;
    const startTime = performance.now();

    function frame(now) {
        const progress = Math.min((now - startTime) / duration, 1);

        feeState.progress = 1 - Math.pow(1 - progress, 3);
        drawFeeChart();

        if (progress < 1) {
            requestAnimationFrame(frame);
        }
    }

    requestAnimationFrame(frame);
}

function initFeeChart() {
    const wrap = document.getElementById("feeWrap");

    if (!wrap) {
        return;
    }

    if (window.ResizeObserver) {
        const observer = new ResizeObserver(function () {
            drawFeeChart();
        });

        observer.observe(wrap);
    }

    window.addEventListener("resize", drawFeeChart);

    animateFeeChart();
}


// ===================================
// 14. TEACHERS, CLASSES & FEES
// ===================================

const TEACHER_KEY = "eduportal-teachers";
const FEE_KEY = "eduportal-fees";

// Enrollment is counted from the roster; capacity is fixed in this demo.
const CLASS_CAPACITY = 40;
const CLASS_COUNT = 11;

const AVATAR_VARIANTS = ["blue", "sky", "indigo", "teal", "violet", "amber"];

const defaultTeachers = [
    {
        id: "T01",
        name: "Ayesha Khan",
        subject: "Mathematics",
        classOf: "Class 9",
        contact: "0300 1122334",
        status: "Active"
    },
    {
        id: "T02",
        name: "Bilal Ahmed",
        subject: "Science",
        classOf: "Class 8",
        contact: "0301 5566778",
        status: "Active"
    },
    {
        id: "T03",
        name: "Sana Malik",
        subject: "English",
        classOf: "Class 1",
        contact: "0302 9988776",
        status: "Active"
    },
    {
        id: "T04",
        name: "Usman Raza",
        subject: "Computer Science",
        classOf: "Class 10",
        contact: "0303 4433221",
        status: "Active"
    },
    {
        id: "T05",
        name: "Hira Fatima",
        subject: "Urdu",
        classOf: "Class 0",
        contact: "0304 7788990",
        status: "Active"
    },
    {
        id: "T06",
        name: "Kamran Iqbal",
        subject: "Physical Education",
        classOf: "",
        contact: "0305 2211334",
        status: "On leave"
    }
];

let teachers = [];
let feeRecords = [];

function readStore(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
    } catch (error) {
        return fallback;
    }
}

function writeStore(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
        console.warn("Could not save " + key + ".", error);
    }
}

function initialsFor(name) {
    return String(name || "")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(function (part) {
            return part.charAt(0).toUpperCase();
        })
        .join("");
}

function saveTeachers() {
    writeStore(TEACHER_KEY, teachers);
}

function loadTeachers() {
    const stored = readStore(TEACHER_KEY, null);

    if (Array.isArray(stored)) {
        teachers = stored;
        return;
    }

    teachers = defaultTeachers.slice();
    saveTeachers();
}

// Fees ------------------------------------------------------------------

function feeAmountForClass(className) {
    const grade = Number(String(className).replace(/[^0-9]/g, ""));

    if (grade >= 8) {
        return 1800;
    }

    if (grade >= 4) {
        return 1500;
    }

    return 1200;
}

function dateFromNow(days) {
    const date = new Date();
    date.setDate(date.getDate() + days);

    return toDateInputValue(date);
}

function saveFees() {
    writeStore(FEE_KEY, feeRecords);
}

function loadFees() {
    const stored = readStore(FEE_KEY, null);
    feeRecords = Array.isArray(stored) ? stored : [];
}

// Keeps exactly one invoice per student, following the roster.
function syncFeeRecords() {
    const roster = readStudentRows();
    const existing = {};

    feeRecords.forEach(function (record) {
        existing[record.studentID] = record;
    });

    let highest = 1000;

    feeRecords.forEach(function (record) {
        const match = /^INV-(\d+)$/.exec(record.invoice || "");

        if (match) {
            highest = Math.max(highest, Number(match[1]));
        }
    });

    feeRecords = roster.map(function (student) {
        const record = existing[student.id];

        if (record) {
            record.name = student.name;
            record.studentClass = student.studentClass;
            return record;
        }

        highest++;

        return {
            studentID: student.id,
            name: student.name,
            studentClass: student.studentClass,
            invoice: "INV-" + highest,
            amount: feeAmountForClass(student.studentClass),
            due: dateFromNow(14),
            status: highest % 2 === 0 ? "Paid" : "Due"
        };
    });

    saveFees();
}

// Teachers ----------------------------------------------------------------

function renderTeachers() {
    const body = document.getElementById("teacherList");

    if (!body) {
        return;
    }

    body.innerHTML = "";

    if (teachers.length === 0) {
        const emptyRow = body.insertRow();
        emptyRow.className = "empty-row";
        emptyRow.insertCell(0).colSpan = 6;
        emptyRow.cells[0].textContent = "No teachers yet. Use Add teacher to create the first record.";
    }

    teachers.forEach(function (teacher, index) {
        const row = body.insertRow();

        const personCell = row.insertCell(0);
        const person = document.createElement("div");
        person.className = "person";

        const avatar = document.createElement("span");
        avatar.className = "person-avatar " + AVATAR_VARIANTS[index % AVATAR_VARIANTS.length];
        avatar.textContent = initialsFor(teacher.name);

        const identity = document.createElement("div");
        const name = document.createElement("strong");
        name.textContent = teacher.name;
        const code = document.createElement("small");
        code.textContent = teacher.id;
        identity.appendChild(name);
        identity.appendChild(code);

        person.appendChild(avatar);
        person.appendChild(identity);
        personCell.appendChild(person);

        row.insertCell(1).textContent = teacher.subject;

        const classCell = row.insertCell(2);

        if (teacher.classOf) {
            classCell.textContent = teacher.classOf;
        } else {
            const pill = document.createElement("span");
            pill.className = "status inactive";
            pill.textContent = "Not assigned";
            classCell.appendChild(pill);
        }

        row.insertCell(3).textContent = teacher.contact;

        const statusCell = row.insertCell(4);
        const status = document.createElement("span");
        status.className = teacher.status === "Active" ? "status present" : "status pending";
        status.textContent = teacher.status;
        statusCell.appendChild(status);

        const actionCell = row.insertCell(5);
        actionCell.className = "actions";

        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.className = "delete-btn";
        removeButton.textContent = "Remove";
        removeButton.onclick = function () {
            deleteTeacher(teacher.id);
        };
        removeButton.dataset.perm = "teacher.manage";
        actionCell.appendChild(removeButton);
    });

    const chip = document.getElementById("teacherTotalChip");

    if (chip) {
        chip.textContent = teachers.length + (teachers.length === 1 ? " teacher" : " teachers");
    }

    applyPermissions();
}

function deleteTeacher(id) {
    if (!requirePermission("teacher.manage", "Only the administrator can change staff records.")) {
        return;
    }

    const teacher = teachers.find(function (item) {
        return item.id === id;
    });

    if (!teacher) {
        return;
    }

    if (!confirm("Remove " + teacher.name + " from the staff list?")) {
        return;
    }

    teachers = teachers.filter(function (item) {
        return item.id !== id;
    });

    saveTeachers();
    renderTeachers();
    renderClasses();

    showToast(teacher.name + " was removed from the staff list.");
}

// Classes -----------------------------------------------------------------

function renderClasses() {
    const grid = document.getElementById("classGrid");

    if (!grid) {
        return;
    }

    const counts = {};

    readStudentRows().forEach(function (student) {
        counts[student.studentClass] = (counts[student.studentClass] || 0) + 1;
    });

    grid.innerHTML = "";

    for (let grade = 0; grade < CLASS_COUNT; grade++) {
        const className = "Class " + grade;
        const enrolled = counts[className] || 0;
        const teacher = teachers.find(function (item) {
            return item.classOf === className;
        });
        const percent = Math.min(Math.round((enrolled / CLASS_CAPACITY) * 100), 100);

        const card = document.createElement("article");
        card.className = "class-card";

        const head = document.createElement("div");
        head.className = "class-card-head";

        const title = document.createElement("strong");
        title.textContent = className;

        const room = document.createElement("span");
        room.className = "module-chip";
        room.textContent = "Room " + (100 + grade);

        head.appendChild(title);
        head.appendChild(room);

        const meta = document.createElement("p");
        meta.className = "class-card-meta";
        meta.textContent = teacher ? teacher.name + " · " + teacher.subject : "No class teacher assigned";

        const bar = document.createElement("div");
        bar.className = "capacity-bar";
        bar.setAttribute("role", "img");
        bar.setAttribute("aria-label", className + " is " + percent + "% full");

        const fill = document.createElement("span");
        fill.style.width = percent + "%";

        if (percent >= 90) {
            fill.classList.add("full");
        } else if (percent >= 60) {
            fill.classList.add("busy");
        }

        bar.appendChild(fill);

        const foot = document.createElement("div");
        foot.className = "class-card-foot";

        const count = document.createElement("span");
        count.textContent = enrolled + " / " + CLASS_CAPACITY + " students";

        const rate = document.createElement("span");
        rate.className = "class-card-percent";
        rate.textContent = percent + "% full";

        foot.appendChild(count);
        foot.appendChild(rate);

        card.appendChild(head);
        card.appendChild(meta);
        card.appendChild(bar);
        card.appendChild(foot);
        grid.appendChild(card);
    }

    const chip = document.getElementById("classTotalChip");

    if (chip) {
        chip.textContent = CLASS_COUNT + " classes";
    }
}

// Fee ledger --------------------------------------------------------------

function renderFees() {
    const body = document.getElementById("feeList");

    if (!body) {
        return;
    }

    body.innerHTML = "";

    if (feeRecords.length === 0) {
        const emptyRow = body.insertRow();
        emptyRow.className = "empty-row";
        emptyRow.insertCell(0).colSpan = 7;
        emptyRow.cells[0].textContent = "No invoices yet. Register a student to generate the first one.";
    }

    feeRecords.forEach(function (record) {
        const row = body.insertRow();

        row.insertCell(0).textContent = record.invoice;
        row.insertCell(1).textContent = record.name;
        row.insertCell(2).textContent = record.studentClass;
        row.insertCell(3).textContent = "$" + formatNumber(record.amount);
        row.insertCell(4).textContent = record.due;

        const statusCell = row.insertCell(5);
        const status = document.createElement("span");
        status.className = record.status === "Paid" ? "status present" : "status pending";
        status.textContent = record.status;
        statusCell.appendChild(status);

        const actionCell = row.insertCell(6);
        actionCell.className = "actions";

        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = record.status === "Paid" ? "absent-btn" : "present-btn";
        toggle.textContent = record.status === "Paid" ? "Mark due" : "Mark paid";
        toggle.onclick = function () {
            toggleFeeStatus(record.studentID);
        };
        toggle.dataset.perm = "fee.edit";
        actionCell.appendChild(toggle);
    });

    updateFeeSummary();
    applyPermissions();
}

function toggleFeeStatus(studentID) {
    if (!requirePermission("fee.edit", "Only the administrator can change fee records.")) {
        return;
    }

    const record = feeRecords.find(function (item) {
        return item.studentID === studentID;
    });

    if (!record) {
        return;
    }

    record.status = record.status === "Paid" ? "Due" : "Paid";
    record.paidOn = record.status === "Paid" ? toDateInputValue(new Date()) : "";

    saveFees();
    renderFees();

    showToast(record.invoice + " marked as " + record.status.toLowerCase() + ".");
}

function updateFeeSummary() {
    let collected = 0;
    let outstanding = 0;
    let defaulters = 0;

    feeRecords.forEach(function (record) {
        if (record.status === "Paid") {
            collected += record.amount;
        } else {
            outstanding += record.amount;
            defaulters++;
        }
    });

    const collectedElement = document.getElementById("feeCollected");
    const outstandingElement = document.getElementById("feeOutstanding");
    const defaultersElement = document.getElementById("feeDefaulters");

    if (collectedElement) {
        collectedElement.textContent = "$" + formatNumber(collected);
    }

    if (outstandingElement) {
        outstandingElement.textContent = "$" + formatNumber(outstanding);
    }

    if (defaultersElement) {
        defaultersElement.textContent = formatNumber(defaulters);
    }
}

// Called after any roster change so the class counts and ledger stay honest.
function refreshRosterModules() {
    syncFeeRecords();
    renderClasses();
    renderFees();
    renderAttendanceRegister();
}

// Teacher form ------------------------------------------------------------

const TEACHER_FIELDS = ["teacherName", "teacherSubject", "teacherClass", "teacherContact"];

function openTeacherForm() {
    if (!requirePermission("teacher.manage", "Only the administrator can change staff records.")) {
        return;
    }

    TEACHER_FIELDS.forEach(function (fieldID) {
        setFieldError(fieldID, "");
    });

    document.getElementById("teacherModal").style.display = "flex";

    const nameField = document.getElementById("teacherName");

    if (nameField) {
        nameField.focus();
    }
}

function closeTeacherForm() {
    document.getElementById("teacherModal").style.display = "none";
}

function saveTeacher() {
    if (!requirePermission("teacher.manage", "Only the administrator can change staff records.")) {
        return;
    }

    const name = document.getElementById("teacherName").value.trim();
    const subject = document.getElementById("teacherSubject").value;
    const classOf = document.getElementById("teacherClass").value;
    const contact = document.getElementById("teacherContact").value.trim();

    let firstInvalid = null;

    function check(fieldID, isValid, message) {
        if (setFieldError(fieldID, isValid ? "" : message) && !firstInvalid) {
            firstInvalid = document.getElementById(fieldID);
        }
    }

    check(
        "teacherName",
        name.length >= 3 && NAME_PATTERN.test(name),
        name === "" ? "Enter the teacher's name." : "Use at least 3 letters, no numbers."
    );

    check("teacherSubject", subject !== "", "Select a subject.");

    // One class teacher per class; leaving this empty is allowed.
    const taken = classOf !== "" && teachers.some(function (item) {
        return item.classOf === classOf;
    });

    check("teacherClass", !taken, taken ? classOf + " already has a class teacher." : "");

    check(
        "teacherContact",
        /^\+?\d{10,15}$/.test(contact.replace(/[\s-]/g, "")),
        contact === "" ? "Enter a contact number." : "Use 10 to 15 digits."
    );

    if (firstInvalid) {
        showToast("Please correct the highlighted fields.");
        firstInvalid.focus();
        return;
    }

    let highest = 0;

    teachers.forEach(function (teacher) {
        const match = /^T(\d+)$/.exec(teacher.id);

        if (match) {
            highest = Math.max(highest, Number(match[1]));
        }
    });

    teachers.push({
        id: "T" + String(highest + 1).padStart(2, "0"),
        name: name,
        subject: subject,
        classOf: classOf,
        contact: contact,
        status: "Active"
    });

    saveTeachers();
    renderTeachers();
    renderClasses();

    TEACHER_FIELDS.forEach(function (fieldID) {
        const field = document.getElementById(fieldID);

        if (field) {
            field.value = "";
        }
    });

    closeTeacherForm();
    showToast(name + " was added to the staff list.");
}

function initModules() {
    loadTeachers();
    loadFees();

    // Fees follow the roster, so they are matched up after the roster loads.
    syncFeeRecords();

    renderTeachers();
    renderClasses();
    renderFees();

    const exportButton = document.getElementById("feeExportBtn");

    if (exportButton) {
        exportButton.addEventListener("click", function () {
            showToast("The fee ledger export is a preview in this demo build.");
        });
    }

    TEACHER_FIELDS.forEach(function (fieldID) {
        const field = document.getElementById(fieldID);

        if (!field) {
            return;
        }

        const handler = function () {
            setFieldError(fieldID, "");
        };

        field.addEventListener("input", handler);
        field.addEventListener("change", handler);
    });
}


// ===================================
// 15. SESSION, ROLES & PERMISSIONS
// ===================================

const SESSION_KEY = "eduportal-session";
const SCHOOL_KEY = "eduportal-school";

// Account labels only. Passwords live on the server and are checked there, so
// nothing in this file can be used to sign in.
const USERS = [
    {
        id: "admin",
        name: "Fayaz Ahmad",
        role: "administrator",
        title: "Administrator",
        email: "fayazahmadfa07@gmail.com"
    },
    {
        id: "head",
        name: "Sana Malik",
        role: "head",
        title: "School Head",
        email: "head@eduportal.edu"
    }
];

// The head runs the academic day; staff records, money and developer tools stay
// with the administrator.
const ROLE_PERMISSIONS = {
    administrator: [
        "student.add",
        "student.edit",
        "student.delete",
        "attendance.mark",
        "notice.publish",
        "timetable.edit",
        "teacher.manage",
        "fee.edit",
        "exam.manage",
        "school.edit",
        "settings.developer"
    ],
    head: [
        "student.add",
        "student.edit",
        "attendance.mark",
        "notice.publish",
        "timetable.edit"
    ]
};

const PERMISSION_LABELS = {
    "student.add": "Add students",
    "student.edit": "Edit students",
    "student.delete": "Delete students",
    "attendance.mark": "Mark attendance",
    "notice.publish": "Publish notices",
    "timetable.edit": "Edit timetable",
    "teacher.manage": "Manage teachers",
    "fee.edit": "Edit fees",
    "exam.manage": "Manage examinations",
    "school.edit": "Edit school profile",
    "settings.developer": "Developer settings"
};

let currentUser = null;
let sessionSince = null;

// The session is an httpOnly cookie the server sets, so the page can only ask
// who it belongs to. Nothing about the signed-in user is kept in storage.
async function readSession() {
    try {
        const response = await fetch("/api/me", { headers: { Accept: "application/json" } });

        if (!response.ok) {
            return null;
        }

        const data = await response.json();

        return data && data.user ? { user: data.user, since: data.since || null } : null;
    } catch (error) {
        // Opened without the server: there is nothing to be signed in to.
        return null;
    }
}

async function endSession() {
    try {
        await fetch("/api/logout", { method: "POST" });
    } catch (error) {
        // The cookie expires server-side anyway; the reload shows the login.
    }

    // Older builds kept the session here; clear it so no stale copy survives.
    try {
        localStorage.removeItem(SESSION_KEY);
    } catch (error) {
        // Nothing to clean up.
    }
}

function can(permission) {
    if (!currentUser) {
        return false;
    }

    const allowed = ROLE_PERMISSIONS[currentUser.role] || [];

    return allowed.indexOf(permission) !== -1;
}

// Mutating actions call this first, so hiding a button is never the only guard.
function requirePermission(permission, message) {
    if (can(permission)) {
        return true;
    }

    showToast(message || "Your account does not have access to that action.");
    return false;
}

function applyPermissions() {
    const nodes = document.querySelectorAll("[data-perm]");

    Array.prototype.forEach.call(nodes, function (node) {
        node.classList.toggle("is-hidden", !can(node.getAttribute("data-perm")));
    });
}

function setText(id, value) {
    const node = document.getElementById(id);

    if (node) {
        node.textContent = value;
    }
}

function firstNameOf(name) {
    return String(name || "").split(" ")[0];
}

async function signOut() {
    // Let the cookie be cleared before the page reloads.
    await endSession();
    window.location.reload();
}

function initLogin() {
    const form = document.getElementById("loginForm");

    if (!form) {
        return;
    }

    const account = document.getElementById("loginUser");
    const password = document.getElementById("loginPassword");
    const error = document.getElementById("loginError");

    // The head is the safer account to leave pre-selected.
    if (account) {
        account.value = "head";
    }

    form.addEventListener("submit", async function (event) {
        event.preventDefault();

        const chosen = account ? account.value : "";
        const typed = password ? password.value : "";
        const submitButton = form.querySelector("button[type='submit']");

        // An empty password is a blank field, not a failed sign-in.
        if (typed === "") {
            if (error) {
                error.textContent = "Enter the password for the selected account.";
            }

            if (password) {
                password.focus();
            }

            return;
        }

        if (error) {
            error.textContent = "";
        }

        if (submitButton) {
            submitButton.disabled = true;
        }

        try {
            const response = await fetch("/api/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ user: chosen, password: typed })
            });

            const contentType = response.headers.get("content-type") || "";

            // A 404 page or HTML reply means this is not the portal server at
            // all, which would otherwise look exactly like a wrong password.
            if (contentType.indexOf("application/json") === -1) {
                if (error) {
                    error.textContent = "The portal server is not answering here. Run \"node server.js\" and open http://127.0.0.1:3000.";
                }

                return;
            }

            if (response.ok) {
                window.location.reload();
                return;
            }

            const data = await response.json().catch(function () {
                return {};
            });

            if (error) {
                error.textContent = data.error || "That password does not match the selected account.";
            }
        } catch (networkError) {
            if (error) {
                error.textContent = "The portal server is not running. Start it with node server.js and open http://127.0.0.1:3000.";
            }
        } finally {
            if (submitButton) {
                submitButton.disabled = false;
            }

            if (password) {
                password.value = "";
                password.focus();
            }
        }
    });

    if (password) {
        password.addEventListener("input", function () {
            if (error) {
                error.textContent = "";
            }
        });
    }
}

function applySession() {
    if (!currentUser) {
        return;
    }

    const initial = currentUser.name.charAt(0).toUpperCase();
    const access = (ROLE_PERMISSIONS[currentUser.role] || []).map(function (permission) {
        return PERMISSION_LABELS[permission] || permission;
    });
    let since = "This session";

    if (sessionSince) {
        const started = new Date(sessionSince);

        if (!isNaN(started.getTime())) {
            since = started.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
        }
    }

    setText("sessionAvatar", initial);
    setText("sessionName", currentUser.name);
    setText("sessionRole", currentUser.title);
    setText("greetingName", firstNameOf(currentUser.name));
    setText("settingsAvatar", initial);
    setText("settingsName", currentUser.name);
    setText("settingsRolePill", currentUser.title);
    setText("settingsRoleChip", currentUser.title);
    setText("settingsEmail", currentUser.email);
    setText("settingsAccess", access.join(" · "));
    setText("settingsSince", since);

    applyPermissions();
}

async function initAuth() {
    const session = await readSession();

    currentUser = session ? session.user : null;
    sessionSince = session ? session.since : null;

    document.documentElement.classList.toggle("is-locked", !currentUser);

    // The tab should not advertise a dashboard the visitor cannot see yet.
    if (!currentUser) {
        document.title = "Sign in \u00b7 EduPortal School Management";
    }

    initLogin();

    if (!currentUser) {
        return false;
    }

    applySession();

    return true;
}


// ===================================
// 16. SETTINGS SCREEN
// ===================================

function readSchoolProfile() {
    let stored = null;

    try {
        stored = JSON.parse(localStorage.getItem(SCHOOL_KEY) || "null");
    } catch (error) {
        stored = null;
    }

    return stored || {
        name: "EduPortal Public School",
        year: "2025 – 2026",
        principal: "Sana Malik",
        contact: "+92 300 1234567"
    };
}

function applySchoolProfile(profile) {
    const termChip = document.querySelector(".term-chip");
    const sessionCard = document.querySelector(".session-card strong");
    const analyticsPeriod = document.getElementById("analyticsPeriod");

    if (termChip) {
        termChip.textContent = "Academic Year " + profile.year;
    }

    if (sessionCard) {
        sessionCard.textContent = profile.year;
    }

    // The chart subtitle names the same year, so it follows the profile too.
    if (analyticsPeriod) {
        analyticsPeriod.textContent = "New admissions per month · " + profile.year;
    }
}

function fillSchoolProfile(profile) {
    const values = {
        schoolName: profile.name,
        schoolYear: profile.year,
        schoolPrincipal: profile.principal,
        schoolContact: profile.contact
    };

    Object.keys(values).forEach(function (id) {
        const input = document.getElementById(id);

        if (input) {
            input.value = values[id];
        }
    });
}

function setSchoolError(message) {
    const slot = document.getElementById("schoolError");

    if (slot) {
        slot.textContent = message || "";
    }
}

function saveSchoolProfile() {
    if (!requirePermission("school.edit", "Only the administrator can change the school profile.")) {
        return;
    }

    const nameField = document.getElementById("schoolName");
    const yearField = document.getElementById("schoolYear");
    const profile = {
        name: nameField ? nameField.value.trim() : "",
        year: yearField ? yearField.value.trim() : "",
        principal: (document.getElementById("schoolPrincipal") || {}).value || "",
        contact: (document.getElementById("schoolContact") || {}).value || ""
    };

    if (!profile.name || !profile.year) {
        setSchoolError("School name and academic year are both required.");
        return;
    }

    setSchoolError("");

    try {
        localStorage.setItem(SCHOOL_KEY, JSON.stringify(profile));
    } catch (error) {
        showToast("Could not save the profile: browser storage is blocked.");
        return;
    }

    applySchoolProfile(profile);
    showToast("School profile saved.");
}

async function renderUserAccounts() {
    const body = document.getElementById("settingsUserList");

    if (!body) {
        return;
    }

    let accounts = USERS;

    try {
        const response = await fetch("/api/accounts");

        if (response.ok) {
            const data = await response.json();

            if (Array.isArray(data.accounts) && data.accounts.length > 0) {
                accounts = data.accounts;
            }
        }
    } catch (error) {
        // Without the API the local labels still list the two demo accounts.
    }

    body.innerHTML = "";

    accounts.forEach(function (user) {
        const row = document.createElement("tr");
        const access = (ROLE_PERMISSIONS[user.role] || []).map(function (permission) {
            return PERMISSION_LABELS[permission] || permission;
        }).join(", ");

        [user.id, user.title, user.email, access].forEach(function (value, index) {
            const cell = document.createElement("td");

            if (index === 1) {
                const pill = document.createElement("span");
                pill.className = "role-pill";
                pill.textContent = value;
                cell.appendChild(pill);
            } else {
                cell.textContent = value;
            }

            row.appendChild(cell);
        });

        body.appendChild(row);
    });
}

function updateDataCounts() {
    setText("dataStudents", String(readStudentRows().length));
    setText("dataTeachers", String(teachers.length));
    setText("dataFees", String(feeRecords.length));
    setText("dataExams", String(exams.length));
    setText("dataNotices", String(readNotices().length));
}

function exportPortalData() {
    if (!requirePermission("settings.developer")) {
        return;
    }

    const payload = {};
    const keys = [
        STUDENT_KEY, TEACHER_KEY, FEE_KEY, EXAM_KEY, MARKS_KEY,
        ATTENDANCE_KEY, NOTICE_KEY, TIMETABLE_KEY, SCHOOL_KEY
    ];

    keys.forEach(function (key) {
        try {
            payload[key] = JSON.parse(localStorage.getItem(key) || "null");
        } catch (error) {
            payload[key] = null;
        }
    });

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "eduportal-data-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast("Portal data exported as JSON.");
}

function resetDemoData() {
    if (!requirePermission("settings.developer")) {
        return;
    }

    if (!window.confirm("Reset students, teachers, fees, exams, results, attendance, notices and the timetable to the demo defaults?")) {
        return;
    }

    [
        STUDENT_KEY, TEACHER_KEY, FEE_KEY, EXAM_KEY, MARKS_KEY,
        ATTENDANCE_KEY, NOTICE_KEY, TIMETABLE_KEY, SCHOOL_KEY
    ].forEach(function (key) {
        try {
            localStorage.removeItem(key);
        } catch (error) {
            // Nothing stored under that key.
        }
    });

    window.location.reload();
}

function initSettings() {
    const profile = readSchoolProfile();
    const editable = can("school.edit");

    fillSchoolProfile(profile);
    applySchoolProfile(profile);
    renderUserAccounts();
    updateDataCounts();

    ["schoolName", "schoolYear", "schoolPrincipal", "schoolContact"].forEach(function (id) {
        const input = document.getElementById(id);

        if (input) {
            input.disabled = !editable;
        }
    });

    const note = document.getElementById("schoolNote");

    if (note && !editable) {
        note.textContent = "Only the administrator can change these details.";
    }

    const themeButton = document.getElementById("settingsThemeBtn");

    if (themeButton) {
        themeButton.addEventListener("click", function () {
            const next = currentTheme() === "dark" ? "light" : "dark";

            applyTheme(next);

            try {
                localStorage.setItem(THEME_KEY, next);
            } catch (error) {
                // Theme still applies for this session.
            }
        });
    }

    const logoutButton = document.getElementById("settingsLogoutBtn");

    if (logoutButton) {
        logoutButton.addEventListener("click", signOut);
    }

    const saveButton = document.getElementById("saveSchoolBtn");

    if (saveButton) {
        saveButton.addEventListener("click", saveSchoolProfile);
    }

    const exportButton = document.getElementById("exportDataBtn");

    if (exportButton) {
        exportButton.addEventListener("click", exportPortalData);
    }

    const resetButton = document.getElementById("resetDataBtn");

    if (resetButton) {
        resetButton.addEventListener("click", resetDemoData);
    }
}


// ===================================
// 17. NOTICES & TIMETABLE
// ===================================

const NOTICE_KEY = "eduportal-notices";
const TIMETABLE_KEY = "eduportal-timetable";

let editingTimetableCell = null;

function readNotices() {
    try {
        const stored = JSON.parse(localStorage.getItem(NOTICE_KEY) || "[]");

        return Array.isArray(stored) ? stored : [];
    } catch (error) {
        return [];
    }
}

function saveNotices(list) {
    try {
        localStorage.setItem(NOTICE_KEY, JSON.stringify(list.slice(0, 20)));
    } catch (error) {
        showToast("Could not save the notice: browser storage is blocked.");
    }
}

function renderNotices() {
    const panel = document.getElementById("announcementPanel");

    if (!panel) {
        return;
    }

    // Re-rendering must not duplicate entries, so previously drawn ones go first.
    Array.prototype.forEach.call(panel.querySelectorAll("[data-notice]"), function (node) {
        node.parentNode.removeChild(node);
    });

    readNotices().slice().reverse().forEach(function (notice) {
        const node = document.createElement("div");
        const dot = document.createElement("span");
        const wrap = document.createElement("div");
        const heading = document.createElement("h4");
        const time = document.createElement("span");
        const body = document.createElement("p");

        node.className = "announcement";
        node.setAttribute("data-notice", "true");

        dot.className = "feed-dot" + (notice.tone ? " " + notice.tone : "");
        dot.setAttribute("aria-hidden", "true");

        // textContent, not innerHTML: notices are typed by the user.
        heading.textContent = notice.title + " ";
        time.className = "feed-time";
        time.textContent = notice.by ? "by " + notice.by : "";
        heading.appendChild(time);

        body.textContent = notice.body;

        wrap.appendChild(heading);
        wrap.appendChild(body);
        node.appendChild(dot);
        node.appendChild(wrap);

        // Insert above the seeded entries; each newer notice lands on top.
        panel.insertBefore(node, panel.querySelector(".announcement"));
    });
}

function initNotices() {
    renderNotices();

    ["noticeTitle", "noticeBody"].forEach(function (id) {
        const field = document.getElementById(id);

        if (!field) {
            return;
        }

        field.addEventListener("input", function () {
            setFieldError(id, "");
        });
    });
}

function openNoticeForm() {
    if (!requirePermission("notice.publish", "Your account cannot publish notices.")) {
        return;
    }

    const modal = document.getElementById("noticeModal");
    const title = document.getElementById("noticeTitle");
    const body = document.getElementById("noticeBody");

    setFieldError("noticeTitle", "");
    setFieldError("noticeBody", "");

    if (title) {
        title.value = "";
    }

    if (body) {
        body.value = "";
    }

    if (modal) {
        modal.style.display = "flex";
    }

    if (title) {
        title.focus();
    }
}

function closeNoticeForm() {
    const modal = document.getElementById("noticeModal");

    if (modal) {
        modal.style.display = "none";
    }
}

function saveNotice() {
    if (!requirePermission("notice.publish")) {
        return;
    }

    const titleField = document.getElementById("noticeTitle");
    const bodyField = document.getElementById("noticeBody");
    const title = titleField ? titleField.value.trim() : "";
    const body = bodyField ? bodyField.value.trim() : "";

    setFieldError("noticeTitle", title.length >= 3 ? "" : "Give the notice a headline of at least 3 characters.");
    setFieldError("noticeBody", body.length >= 5 ? "" : "Write a message of at least 5 characters.");

    if (title.length < 3 || body.length < 5) {
        return;
    }

    const notices = readNotices();

    notices.unshift({
        title: title,
        body: body,
        by: firstNameOf(currentUser.name),
        tone: "green",
        at: new Date().toISOString()
    });

    saveNotices(notices);
    renderNotices();
    updateDataCounts();
    closeNoticeForm();
    showToast("Notice published to the announcement board.");
}

function timetableTable() {
    return document.querySelector(".timetable");
}

function timetableRows() {
    const table = timetableTable();

    if (!table || !table.tBodies.length) {
        return [];
    }

    return Array.prototype.slice.call(table.tBodies[0].rows).map(function (row) {
        return Array.prototype.slice.call(row.cells).map(function (cell) {
            const span = cell.querySelector(".subject");

            return {
                subject: span ? span.textContent.trim() : "",
                tone: span ? span.className.replace("subject", "").trim() : ""
            };
        });
    });
}

function saveTimetable() {
    try {
        localStorage.setItem(TIMETABLE_KEY, JSON.stringify(timetableRows()));
    } catch (error) {
        showToast("Could not save the timetable: browser storage is blocked.");
    }
}

function restoreTimetable() {
    let stored = null;
    const table = timetableTable();

    try {
        stored = JSON.parse(localStorage.getItem(TIMETABLE_KEY) || "null");
    } catch (error) {
        stored = null;
    }

    if (!Array.isArray(stored) || !table || !table.tBodies.length) {
        return;
    }

    Array.prototype.forEach.call(table.tBodies[0].rows, function (row, rowIndex) {
        const storedRow = stored[rowIndex];

        if (!Array.isArray(storedRow)) {
            return;
        }

        Array.prototype.forEach.call(row.cells, function (cell, cellIndex) {
            const entry = storedRow[cellIndex];
            const span = cell.querySelector(".subject");

            if (!entry || !span) {
                return;
            }

            span.textContent = entry.subject;
            span.className = "subject" + (entry.tone ? " " + entry.tone : "");
        });
    });
}

function initTimetable() {
    const table = timetableTable();

    if (!table) {
        return;
    }

    restoreTimetable();

    const editable = can("timetable.edit");

    table.classList.toggle("is-editable", editable);

    if (!editable) {
        return;
    }

    table.addEventListener("click", function (event) {
        const cell = event.target.closest("td");

        if (!cell) {
            return;
        }

        openTimetableForm(cell);
    });
}

function openTimetableForm(cell) {
    const span = cell.querySelector(".subject");
    const modal = document.getElementById("timetableModal");
    const subject = document.getElementById("timetableSubject");
    const category = document.getElementById("timetableCategory");
    const dayHead = document.querySelectorAll(".timetable thead th")[cell.cellIndex];
    const period = cell.parentNode.cells[0];
    const tone = span ? span.className.replace("subject", "").trim() : "";

    editingTimetableCell = cell;

    setText("timetableSlot", (dayHead ? dayHead.textContent.trim() : "") +
        " · " + (period ? period.textContent.trim() : ""));
    setFieldError("timetableSubject", "");

    if (subject) {
        subject.value = span ? span.textContent.trim() : "";
    }

    if (category) {
        category.value = tone;
    }

    if (modal) {
        modal.style.display = "flex";
    }

    if (subject) {
        subject.focus();
    }
}

function closeTimetableForm() {
    const modal = document.getElementById("timetableModal");

    editingTimetableCell = null;

    if (modal) {
        modal.style.display = "none";
    }
}

function saveTimetableEntry() {
    if (!requirePermission("timetable.edit")) {
        return;
    }

    if (!editingTimetableCell) {
        return;
    }

    const subject = document.getElementById("timetableSubject");
    const category = document.getElementById("timetableCategory");
    const value = subject ? subject.value.trim() : "";

    if (value.length < 3) {
        setFieldError("timetableSubject", "Enter a subject name of at least 3 characters.");
        return;
    }

    setFieldError("timetableSubject", "");

    const span = editingTimetableCell.querySelector(".subject");
    const tone = category ? category.value : "";

    if (span) {
        span.textContent = value;
        span.className = "subject" + (tone ? " " + tone : "");
    }

    saveTimetable();
    closeTimetableForm();
    showToast("Timetable updated.");
}


// ===================================
// 18. EXAMINATIONS
// ===================================

const EXAM_KEY = "eduportal-exams";

let exams = [];

// Dates are stored as YYYY-MM-DD, so string order is date order. A test is never
// marked completed by hand: its state follows from today's date.
function examStatusOf(exam) {
    const today = toDateInputValue(new Date());

    if (exam.date === today) {
        return "Today";
    }

    return exam.date < today ? "Completed" : "Upcoming";
}

function formatShortDate(value) {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const parts = String(value || "").split("-");
    const month = months[Number(parts[1]) - 1];

    if (parts.length !== 3 || !month) {
        return value || "—";
    }

    return Number(parts[2]) + " " + month + " " + parts[0];
}

// Seeded dates are relative to today, so the demo always has past and future
// tests no matter when it is opened.
function seedExams() {
    return [
        {
            id: "EX01",
            name: "First term Mathematics",
            subject: "Mathematics",
            classOf: "Class 9",
            date: dateFromNow(-24),
            marks: 100
        },
        {
            id: "EX02",
            name: "Mid-term Science",
            subject: "Science",
            classOf: "Class 8",
            date: dateFromNow(-6),
            marks: 75
        },
        {
            id: "EX03",
            name: "Unit test English",
            subject: "English",
            classOf: "Class 6",
            date: dateFromNow(9),
            marks: 50
        },
        {
            id: "EX04",
            name: "Computer practical",
            subject: "Computer Science",
            classOf: "Class 10",
            date: dateFromNow(31),
            marks: 40
        }
    ];
}

function saveExams() {
    writeStore(EXAM_KEY, exams);
}

function loadExams() {
    const stored = readStore(EXAM_KEY, null);

    if (Array.isArray(stored)) {
        exams = stored;
        return;
    }

    exams = seedExams();
    saveExams();
}

function renderExams() {
    const body = document.getElementById("examList");

    if (!body) {
        return;
    }

    body.innerHTML = "";

    // Tests still to come rise to the top, nearest first; completed ones follow,
    // most recent first.
    const ordered = exams.slice().sort(function (a, b) {
        const aDone = examStatusOf(a) === "Completed";
        const bDone = examStatusOf(b) === "Completed";

        if (aDone !== bDone) {
            return aDone ? 1 : -1;
        }

        const order = String(a.date).localeCompare(String(b.date));

        return aDone ? -order : order;
    });

    if (ordered.length === 0) {
        const emptyRow = body.insertRow();
        emptyRow.className = "empty-row";
        emptyRow.insertCell(0).colSpan = 9;
        emptyRow.cells[0].textContent = "No tests recorded yet. Use Add test to schedule the first one.";
    }

    // Who sits a test is not stored on the test: it is counted from the roster.
    const sitters = {};

    readStudentRows().forEach(function (student) {
        sitters[student.studentClass] = (sitters[student.studentClass] || 0) + 1;
    });

    ordered.forEach(function (exam) {
        const row = body.insertRow();

        const testCell = row.insertCell(0);
        const person = document.createElement("div");
        const identity = document.createElement("div");
        const name = document.createElement("strong");
        const code = document.createElement("small");

        person.className = "person";
        name.textContent = exam.name;
        code.textContent = exam.id;
        identity.appendChild(name);
        identity.appendChild(code);
        person.appendChild(identity);
        testCell.appendChild(person);

        row.insertCell(1).textContent = exam.classOf;
        row.insertCell(2).textContent = exam.subject;
        row.insertCell(3).textContent = formatShortDate(exam.date);
        row.insertCell(4).textContent = formatNumber(exam.marks);
        row.insertCell(5).textContent = String(sitters[exam.classOf] || 0);

        // Results are counted from the marks store, never kept on the test.
        const results = marksSummaryFor(exam);
        const resultsCell = row.insertCell(6);

        if (results.entered === 0) {
            resultsCell.textContent = "—";
        } else {
            const marked = Math.max(results.sitters, results.entered);
            resultsCell.textContent = results.entered + "/" + marked + " · " + results.average + "%";
        }

        const state = examStatusOf(exam);
        const statusCell = row.insertCell(7);
        const status = document.createElement("span");

        status.className = "status " + (state === "Completed" ? "inactive" : state === "Today" ? "pending" : "present");
        status.textContent = state;
        statusCell.appendChild(status);

        const actionCell = row.insertCell(8);
        const resultsButton = document.createElement("button");
        const removeButton = document.createElement("button");

        actionCell.className = "actions";

        resultsButton.type = "button";
        resultsButton.className = "edit-btn";
        resultsButton.textContent = "Results";
        resultsButton.onclick = function () {
            openMarksForm(exam.id);
        };
        resultsButton.dataset.perm = "exam.manage";

        removeButton.type = "button";
        removeButton.className = "delete-btn";
        removeButton.textContent = "Remove";
        removeButton.onclick = function () {
            deleteExam(exam.id);
        };
        removeButton.dataset.perm = "exam.manage";

        actionCell.appendChild(resultsButton);
        actionCell.appendChild(removeButton);
    });

    updateExamSummary(ordered);
    applyPermissions();
}

function updateExamSummary(ordered) {
    let upcoming = 0;
    let completed = 0;
    let next = null;

    ordered.forEach(function (exam) {
        if (examStatusOf(exam) === "Completed") {
            completed++;
            return;
        }

        upcoming++;

        if (!next || exam.date < next.date) {
            next = exam;
        }
    });

    setText("examTotalChip", exams.length + (exams.length === 1 ? " test" : " tests"));
    setText("examUpcoming", String(upcoming));
    setText("examCompleted", String(completed));
    setText("examNext", next ? formatShortDate(next.date) : "—");
}

function deleteExam(id) {
    if (!requirePermission("exam.manage", "Only the administrator can change examination records.")) {
        return;
    }

    const exam = exams.find(function (item) {
        return item.id === id;
    });

    if (!exam) {
        return;
    }

    if (!confirm("Remove " + exam.name + " from the examination record?")) {
        return;
    }

    exams = exams.filter(function (item) {
        return item.id !== id;
    });

    saveExams();
    renderExams();
    updateDataCounts();

    showToast(exam.name + " was removed.");
}

const EXAM_FIELDS = ["examName", "examSubject", "examClass", "examDate", "examMarks"];

function openExamForm() {
    if (!requirePermission("exam.manage", "Only the administrator can add tests.")) {
        return;
    }

    EXAM_FIELDS.forEach(function (fieldID) {
        setFieldError(fieldID, "");
    });

    const dateField = document.getElementById("examDate");

    if (dateField && dateField.value === "") {
        dateField.value = toDateInputValue(new Date());
    }

    document.getElementById("examModal").style.display = "flex";

    const nameField = document.getElementById("examName");

    if (nameField) {
        nameField.focus();
    }
}

function closeExamForm() {
    document.getElementById("examModal").style.display = "none";
}

function saveExam() {
    if (!requirePermission("exam.manage", "Only the administrator can add tests.")) {
        return;
    }

    const name = document.getElementById("examName").value.trim();
    const subject = document.getElementById("examSubject").value;
    const classOf = document.getElementById("examClass").value;
    const date = document.getElementById("examDate").value;
    const marksValue = document.getElementById("examMarks").value.trim();
    const marks = Number(marksValue);

    let firstInvalid = null;

    function check(fieldID, isValid, message) {
        if (setFieldError(fieldID, isValid ? "" : message) && !firstInvalid) {
            firstInvalid = document.getElementById(fieldID);
        }
    }

    // One test per class per day; recording the same paper twice is a mistake.
    const duplicate = classOf !== "" && date !== "" && exams.some(function (item) {
        return item.classOf === classOf && item.date === date && item.name.toLowerCase() === name.toLowerCase();
    });

    let nameMessage = "";

    if (name === "") {
        nameMessage = "Enter the test name.";
    } else if (name.length < 3) {
        nameMessage = "Use at least 3 characters.";
    } else if (duplicate) {
        nameMessage = "That test is already recorded for " + classOf + " on this date.";
    }

    check("examName", nameMessage === "", nameMessage);
    check("examSubject", subject !== "", "Select a subject.");
    check("examClass", classOf !== "", "Select the class sitting the test.");
    check("examDate", /^\d{4}-\d{2}-\d{2}$/.test(date), date === "" ? "Choose the test date." : "Use a valid date.");

    const marksValid = Number.isInteger(marks) && marks >= 1 && marks <= 1000;

    check(
        "examMarks",
        marksValid,
        marksValue === "" ? "Enter the total marks." : "Use a whole number between 1 and 1000."
    );

    if (firstInvalid) {
        showToast("Please correct the highlighted fields.");
        firstInvalid.focus();
        return;
    }

    let highest = 0;

    exams.forEach(function (exam) {
        const match = /^EX(\d+)$/.exec(exam.id);

        if (match) {
            highest = Math.max(highest, Number(match[1]));
        }
    });

    exams.push({
        id: "EX" + String(highest + 1).padStart(2, "0"),
        name: name,
        subject: subject,
        classOf: classOf,
        date: date,
        marks: marks
    });

    saveExams();
    renderExams();
    updateDataCounts();

    EXAM_FIELDS.forEach(function (fieldID) {
        const field = document.getElementById(fieldID);

        if (field) {
            field.value = "";
        }
    });

    closeExamForm();
    showToast(name + " was added for " + classOf + ".");
}

function initExams() {
    loadExams();
    renderExams();

    EXAM_FIELDS.forEach(function (fieldID) {
        const field = document.getElementById(fieldID);

        if (!field) {
            return;
        }

        const handler = function () {
            setFieldError(fieldID, "");
        };

        field.addEventListener("input", handler);
        field.addEventListener("change", handler);
    });
}

// Exam results ------------------------------------------------------------

// marks = { "EX03": { "ST001": 42 } }; a test with no entries has no key at all.
const MARKS_KEY = "eduportal-marks";

let editingExamId = null;

function readMarksStore() {
    const stored = readStore(MARKS_KEY, null);

    return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
}

function marksForExam(examID) {
    const entry = readMarksStore()[examID];

    return entry && typeof entry === "object" ? entry : {};
}

// The table's Results cell is derived from the stored marks and the roster.
function marksSummaryFor(exam) {
    const entry = marksForExam(exam.id);
    const entered = Object.keys(entry);
    const sitters = readStudentRows().filter(function (student) {
        return student.studentClass === exam.classOf;
    }).length;

    if (entered.length === 0) {
        return { entered: 0, sitters: sitters, average: 0 };
    }

    let total = 0;

    entered.forEach(function (studentID) {
        total += Number(entry[studentID]) || 0;
    });

    const average = exam.marks > 0 ? Math.round((total / entered.length / exam.marks) * 100) : 0;

    return { entered: entered.length, sitters: sitters, average: average };
}

function openMarksForm(examID) {
    if (!requirePermission("exam.manage", "Only the administrator can enter results.")) {
        return;
    }

    const exam = exams.find(function (item) {
        return item.id === examID;
    });

    if (!exam) {
        return;
    }

    const students = readStudentRows().filter(function (student) {
        return student.studentClass === exam.classOf;
    });

    if (students.length === 0) {
        showToast("No students are enrolled in " + exam.classOf + " yet.");
        return;
    }

    const body = document.getElementById("marksList");

    if (!body) {
        return;
    }

    const entered = marksForExam(exam.id);
    const error = document.getElementById("marksError");

    editingExamId = exam.id;
    body.innerHTML = "";

    setText("marksTitle", "Results · " + exam.name);
    setText("marksSub", exam.classOf + " · " + exam.subject + " · out of " + exam.marks + " marks · " + formatShortDate(exam.date));

    if (error) {
        error.textContent = "";
    }

    students.forEach(function (student) {
        const row = body.insertRow();

        row.insertCell(0).textContent = student.name;
        row.insertCell(1).textContent = student.id;

        const cell = row.insertCell(2);
        const input = document.createElement("input");

        input.type = "number";
        input.min = "0";
        input.max = String(exam.marks);
        input.step = "1";
        input.className = "marks-input";
        input.dataset.studentId = student.id;
        input.value = typeof entered[student.id] === "number" ? String(entered[student.id]) : "";
        input.setAttribute("aria-label", "Marks for " + student.name);
        cell.appendChild(input);
    });

    document.getElementById("marksModal").style.display = "flex";

    const firstInput = body.querySelector("input");

    if (firstInput) {
        firstInput.focus();
    }
}

function saveMarks() {
    if (!requirePermission("exam.manage", "Only the administrator can enter results.")) {
        return;
    }

    const exam = exams.find(function (item) {
        return item.id === editingExamId;
    });

    if (!exam) {
        closeMarksForm();
        return;
    }

    const inputs = document.querySelectorAll("#marksList input");
    const error = document.getElementById("marksError");
    const entry = {};
    let invalid = 0;
    let firstInvalid = null;

    Array.prototype.forEach.call(inputs, function (input) {
        const value = input.value.trim();
        const marks = Number(value);

        // Blank means "not marked yet": allowed, and simply not stored.
        const valid = value === "" || (Number.isInteger(marks) && marks >= 0 && marks <= exam.marks);

        input.classList.toggle("is-invalid", !valid);
        input.setAttribute("aria-invalid", valid ? "false" : "true");

        if (!valid) {
            invalid++;

            if (!firstInvalid) {
                firstInvalid = input;
            }

            return;
        }

        if (value !== "") {
            entry[input.dataset.studentId] = marks;
        }
    });

    if (invalid > 0) {
        if (error) {
            error.textContent = "Marks must be whole numbers between 0 and " + exam.marks + ".";
        }

        showToast("Please correct the highlighted marks.");

        if (firstInvalid) {
            firstInvalid.focus();
        }

        return;
    }

    const store = readMarksStore();

    // Clearing every box removes the test's results instead of storing zeros.
    if (Object.keys(entry).length === 0) {
        delete store[exam.id];
    } else {
        store[exam.id] = entry;
    }

    writeStore(MARKS_KEY, store);

    closeMarksForm();
    renderExams();
    showToast("Results saved for " + exam.name + ".");
}

function closeMarksForm() {
    const modal = document.getElementById("marksModal");

    if (modal) {
        modal.style.display = "none";
    }

    editingExamId = null;
}


// ===================================
// 19. START THE DASHBOARD
// ===================================

async function initDashboard() {

    // The login form has to be live even while the portal itself is locked.
    if (!(await initAuth())) {
        return;
    }

    renderTodayDate();

    initSidebarCollapse();

    // Restore the saved roster before the counters animate so the numbers agree.
    loadStudents();

    initStats();

    initNavigation();

    initTopbar();

    initTheme();

    initQuickActions();

    initStudentForm();

    initCharts();

    // The register needs the roster, so it starts after the rows are restored.
    initAttendance();

    // Modules read the roster, so they start after it has been restored.
    initModules();

    // The exam table has to be loaded before Settings counts its records.
    initExams();

    initSettings();

    initNotices();

    initTimetable();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDashboard);
} else {
    initDashboard();
}
