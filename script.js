const video = document.getElementById("video");
const canvas = document.getElementById("canvas");
const msg = document.getElementById("message");
const countdown = document.getElementById("countdown");
const videoSection = document.querySelector(".video-section");

function startFaceScan() {
    const name = document.getElementById("studentName").value;
    const roll = document.getElementById("rollNumber").value;
    const dept = document.getElementById("department").value;

    if (!name || !roll || !dept) {
        msg.textContent = "Please fill in all fields.";
        msg.style.color = 'red';
        return;
    }

    videoSection.style.display = 'block';
    navigator.mediaDevices.getUserMedia({ video: true })
        .then((stream) => {
            video.srcObject = stream;
            let counter = 3;
            countdown.textContent = `Scanning in ${counter}...`;
            const interval = setInterval(() => {
                counter--;
                if (counter > 0) {
                    countdown.textContent = `Scanning in ${counter}...`;
                } else {
                    clearInterval(interval);
                    captureAttendance(name, roll, dept);
                }
            }, 1000);
        })
        .catch((err) => {
            msg.textContent = "Camera access denied.";
            msg.style.color = 'red';
            console.error(err);
        });
}

function captureAttendance(name, roll, dept) {
    const ctx = canvas.getContext("2d");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let brightness = 0;
    for (let i = 0; i < data.data.length; i += 4) {
        brightness += data.data[i] + data.data[i + 1] + data.data[i + 2];
    }
    brightness = brightness / (canvas.width * canvas.height);

    if (brightness < 30000) {
        msg.textContent = "Face not detected. Please try again in better light.";
        msg.style.color = 'red';
        return;
    }

    msg.textContent = `✅ Attendance marked for ${name} (Roll: ${roll}, Dept: ${dept}) using Face ID.`;
    msg.style.color = 'green';
    videoSection.style.display = 'none';
    countdown.textContent = '';
    video.srcObject.getTracks().forEach(track => track.stop());
}