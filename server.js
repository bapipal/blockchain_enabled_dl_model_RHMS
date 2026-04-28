require('dotenv').config();

const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const upload = multer({ dest: 'uploads/' });

const app = express();
app.use(express.json());

app.use(session({
    secret: 'secret123',
    resave: false,
    saveUninitialized: true
}));

const BASE = "/home/b49/fabric-samples/test-network";


// ================= LOGIN =================
app.post('/login', (req, res) => {
    const { username } = req.body;

    const userPath = `${BASE}/organizations/peerOrganizations/org1.example.com/users/${username}@org1.example.com`;

    if (!fs.existsSync(userPath)) {
        return res.json({ success: false, error: "❌ Invalid username" });
    }

    req.session.user = { username };
    res.json({ success: true });
});

app.post('/patient-login', (req, res) => {
    const { username } = req.body;

    const userPath = `${BASE}/organizations/peerOrganizations/org2.example.com/users/${username}@org2.example.com`;

    if (!fs.existsSync(userPath)) {
        return res.json({ success: false, error: "❌ Invalid patient" });
    }

    req.session.user = {
        username,
        role: "patient",
        org: "org2"
    };

    res.json({ success: true });
});

// ================= SESSION =================
app.get('/session', (req, res) => {
    res.json(req.session.user || {});
});


// ================= LOGIN PAGE =================
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'login.html'));
});


// ================= DASHBOARD =================
app.get('/dashboard', (req, res) => {
    if (!req.session.user) return res.redirect('/');
    res.sendFile(path.join(__dirname, 'index.html'));
});


// BLOCK DIRECT ACCESS
app.get('/index.html', (req, res) => {
    if (!req.session.user) return res.redirect('/');
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/patient-dashboard', (req, res) => {
    if (!req.session.user || req.session.user.role !== "patient") {
        return res.redirect('/');
    }

    res.sendFile(path.join(__dirname, 'patient.html'));
});


// ================= AUTH =================
function requireLogin(req, res, next) {
    if (!req.session.user) {
        return res.json({ success: false, error: "Login required" });
    }
    next();
}


// ================= ENV =================
function buildEnv(user) {
    return `
    export CORE_PEER_LOCALMSPID=Org1MSP &&
    export CORE_PEER_MSPCONFIGPATH=$PWD/organizations/peerOrganizations/org1.example.com/users/${user.username}@org1.example.com/msp &&
    export CORE_PEER_ADDRESS=localhost:7051 &&
    `;
}

function buildEnv2(user) {
    return `
    export CORE_PEER_LOCALMSPID=Org2MSP &&
    export CORE_PEER_MSPCONFIGPATH=$PWD/organizations/peerOrganizations/org2.example.com/users/${user.username}@org2.example.com/msp &&
    export CORE_PEER_ADDRESS=localhost:9051 &&
    `;
}

// 🔐 ENCRYPTION FUNCTION (ADD HERE)
function encryptFile(inputPath, outputPath, key) {
    const iv = crypto.randomBytes(16);

    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);

    const input = fs.createReadStream(inputPath);
    const output = fs.createWriteStream(outputPath);

    // first write IV
    output.write(iv);

    input.pipe(cipher).pipe(output);
}


// ================= CREATE =================
app.post('/create', requireLogin, (req, res) => {
    const { id, hr, prediction } = req.body;
    const user = req.session.user;

    const cmd = `
    cd ${BASE} &&
    export FABRIC_CFG_PATH=$PWD/../config/ &&

    export CORE_PEER_LOCALMSPID=Org1MSP &&
    export CORE_PEER_MSPCONFIGPATH=$PWD/organizations/peerOrganizations/org1.example.com/users/${user.username}@org1.example.com/msp &&
    export CORE_PEER_ADDRESS=localhost:7051 &&

    peer chaincode invoke -o localhost:7050 \
    --ordererTLSHostnameOverride orderer.example.com \
    --tls \
    --cafile $PWD/organizations/ordererOrganizations/example.com/tlsca/tlsca.example.com-cert.pem \
    -C mychannel -n basic \
    --peerAddresses localhost:7051 \
    --tlsRootCertFiles $PWD/organizations/peerOrganizations/org1.example.com/tlsca/tlsca.org1.example.com-cert.pem \
    --peerAddresses localhost:9051 \
    --tlsRootCertFiles $PWD/organizations/peerOrganizations/org2.example.com/tlsca/tlsca.org2.example.com-cert.pem \
    --waitForEvent \
    -c '{"function":"CreatePatient","Args":["${id}","${hr}","${prediction}","NA"]}'
    `;


    exec(cmd, { shell: "/bin/bash" }, (err, stdout, stderr) => {

        const output = (stdout || "") + (stderr || "");

        // ❌ Real crash (command failed)
        if (err && !output.includes("status:200")) {
            return res.json({
                success: false,
                error: output
            });
        }

        // ✅ SUCCESS (check BOTH stdout + stderr)
        if (output.includes("status:200")) {
            return res.json({
                success: true,
                message: `New patient ${id} added successfully ✅`
            });
        }

        // ❌ Only if truly failed
        return res.json({
            success: false,
            error: output
        });
    });
});


// ================= UPDATE =================
app.post('/update', requireLogin, (req, res) => {
    const { id, hr, prediction } = req.body;
    const user = req.session.user;

    const cmd = `
    cd ${BASE} &&
    export FABRIC_CFG_PATH=$PWD/../config/ &&

    export CORE_PEER_LOCALMSPID=Org1MSP &&
    export CORE_PEER_MSPCONFIGPATH=$PWD/organizations/peerOrganizations/org1.example.com/users/${user.username}@org1.example.com/msp &&
    export CORE_PEER_ADDRESS=localhost:7051 &&

    peer chaincode invoke -o localhost:7050 \
    --ordererTLSHostnameOverride orderer.example.com \
    --tls \
    --cafile $PWD/organizations/ordererOrganizations/example.com/tlsca/tlsca.example.com-cert.pem \
    -C mychannel -n basic \
    --peerAddresses localhost:7051 \
    --tlsRootCertFiles $PWD/organizations/peerOrganizations/org1.example.com/tlsca/tlsca.org1.example.com-cert.pem \
    --peerAddresses localhost:9051 \
    --tlsRootCertFiles $PWD/organizations/peerOrganizations/org2.example.com/tlsca/tlsca.org2.example.com-cert.pem \
    --waitForEvent \
    -c '{"function":"UpdatePatient","Args":["${id}","${hr}","${prediction}","NA"]}'
    `;

    exec(cmd, { shell: "/bin/bash" }, (err, stdout, stderr) => {

        const output = (stdout || "") + (stderr || "");

        // ❌ real failure
        if (err && !output.includes("status:200")) {
            return res.json({
                success: false,
                error: output
            });
        }

        // ✅ success
        if (output.includes("status:200")) {
            return res.json({
                success: true,
                message: `Patient ${id} updated successfully ✅`
            });
        }

        // ❌ fallback
        return res.json({
            success: false,
            error: output
        });
    });
});

// upload ecg
app.post('/upload-ecg', requireLogin, upload.single('ecg'), (req, res) => {

    if (req.session.user.role !== "patient") {
        return res.json({ success: false, error: "Unauthorized" });
    }

    const user = req.session.user;
    const patientId = user.username;



    const filePath = req.file.path;

    // 🔥 run python model
    exec(`python3 ${BASE}/predict.py ${filePath}`, (err, stdout, stderr) => {

        if (err) {
            return res.json({ success: false, error: err.message });
        }

        try {
            const result = JSON.parse(stdout);

            const prediction = result.prediction;
            const imageHash = result.imageHash;

            // 🔐 CREATE KEY
            const key = crypto.createHash('sha256')
                .update(process.env.SECRET_KEY)
                .digest();

            // 📁 PATHS
            const inputPath = filePath;
            const outputPath = path.join(__dirname, 'storage/encrypted', `${imageHash}.enc`);

            // 🔐 ENCRYPT FILE
            encryptFile(inputPath, outputPath, key);

            // ❌ DELETE ORIGINAL FILE
            // fs.unlinkSync(inputPath);
            setTimeout(() => {
                fs.unlinkSync(inputPath);
            }, 500);



            // 🔥 OPTIONAL: fake HR (keep for now)
            // const hr = Math.floor(Math.random() * 40) + 60;
            const hr = "N/A";

            // 🔥 NOW run blockchain command
            const cmd = `
            cd ${BASE} &&
            export FABRIC_CFG_PATH=$PWD/../config/ &&

            export CORE_PEER_LOCALMSPID=Org2MSP &&
            export CORE_PEER_MSPCONFIGPATH=$PWD/organizations/peerOrganizations/org2.example.com/users/${patientId}@org2.example.com/msp &&
            export CORE_PEER_ADDRESS=localhost:9051 &&

            peer chaincode invoke -o localhost:7050 \
            --ordererTLSHostnameOverride orderer.example.com \
            --tls \
            --cafile $PWD/organizations/ordererOrganizations/example.com/tlsca/tlsca.example.com-cert.pem \
            -C mychannel -n basic \
            --peerAddresses localhost:7051 \
            --tlsRootCertFiles $PWD/organizations/peerOrganizations/org1.example.com/tlsca/tlsca.org1.example.com-cert.pem \
            --peerAddresses localhost:9051 \
            --tlsRootCertFiles $PWD/organizations/peerOrganizations/org2.example.com/tlsca/tlsca.org2.example.com-cert.pem \
            --waitForEvent \
            -c '{"function":"UpdatePatient","Args":["${patientId}","${hr}","${prediction}","${imageHash}"]}'
            `;

            exec(cmd, { shell: "/bin/bash" }, (err2, stdout2, stderr2) => {

                const output = (stdout2 || "") + (stderr2 || "");

                if (output.includes("status:200")) {
                    return res.json({
                        success: true,
                        prediction
                    });
                }

                res.json({ success: false, error: output });
            });

        } catch (e) {
            res.json({ success: false, error: stdout });
        }
    });

});

// ================= GET =================
app.get('/patient/:id', requireLogin, (req, res) => {
    const user = req.session.user;

    const cmd = `
    cd ${BASE} &&
    export FABRIC_CFG_PATH=$PWD/../config/ &&
    ${buildEnv(user)}

    peer chaincode query -C mychannel -n basic \
    -c '{"Args":["GetPatientById","${req.params.id}"]}'
    `;

    exec(cmd, { shell: "/bin/bash" }, (err, stdout) => {

        if (err) {
            return res.json({ success: false, error: err.message });
        }

        try {
            const json = stdout.substring(stdout.indexOf('{'), stdout.lastIndexOf('}') + 1);
            const parsed = JSON.parse(json);

            res.json({
                success: true,
                data: parsed.data
            });

        } catch {
            res.json({ success: false, error: stdout });
        }
    });
});


// ================= HISTORY =================
app.get('/history/:id', requireLogin, (req, res) => {
    const user = req.session.user;

    const cmd = `
    cd ${BASE} &&
    export FABRIC_CFG_PATH=$PWD/../config/ &&
    ${buildEnv(user)}

    peer chaincode query -C mychannel -n basic \
    -c '{"Args":["GetPatientHistory","${req.params.id}"]}'
    `;

    exec(cmd, { shell: "/bin/bash" }, (err, stdout) => {

        if (err) {
            return res.json({ success: false, error: err.message });
        }

        try {
            const json = stdout.substring(stdout.indexOf('['), stdout.lastIndexOf(']') + 1);
            const parsed = JSON.parse(json);

            res.json({
                success: true,
                data: parsed
            });

        } catch {
            res.json({ success: false, error: stdout });
        }
    });
});

// history by patient 
app.get('/my-history', requireLogin, (req, res) => {

    if (req.session.user.role !== "patient") {
        return res.json({ success: false });
    }

    const id = req.session.user.username;
    const user = req.session.user;

    const cmd = `
    cd ${BASE} &&
    export FABRIC_CFG_PATH=$PWD/../config/ &&
    ${buildEnv2(user)}

    peer chaincode query -C mychannel -n basic \
    --tls \
    --cafile $PWD/organizations/ordererOrganizations/example.com/tlsca/tlsca.example.com-cert.pem \
    --peerAddresses localhost:9051 \
    --tlsRootCertFiles $PWD/organizations/peerOrganizations/org2.example.com/tlsca/tlsca.org2.example.com-cert.pem \
    -c '{"Args":["GetPatientHistory","${id}"]}'
    `;



    exec(cmd, { shell: "/bin/bash" }, (err, stdout, stderr) => {



        const output = (stdout || "") + (stderr || "");

        // ❌ real failure only
        if (err && !output.includes("status:200")) {
            return res.json({ success: false, error: output });
        }

        // ✅ success
        if (stdout.includes('[')) {
            try {
                const json = stdout.substring(stdout.indexOf('['), stdout.lastIndexOf(']') + 1);
                const parsed = JSON.parse(json);

                return res.json({ success: true, data: parsed });
            } catch {
                return res.json({ success: false, error: "Parse error" });
            }
        }

        // ❌ fallback
        res.json({ success: false, error: output });


    });
});

// 🔥 IMAGE VIEW (ADD HERE)
app.get('/image/:hash', (req, res) => {

    const hash = req.params.hash;

    const filePath = path.join(__dirname, 'storage/encrypted', `${hash}.enc`);

    if (!fs.existsSync(filePath)) {
        return res.status(404).send("Image not found");
    }

    const key = crypto.createHash('sha256')
        .update(process.env.SECRET_KEY)
        .digest();

    const input = fs.readFileSync(filePath);

    const iv = input.slice(0, 16);
    const encryptedData = input.slice(16);

    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);

    const decrypted = Buffer.concat([
        decipher.update(encryptedData),
        decipher.final()
    ]);

    const recalculatedHash = crypto
        .createHash('sha256')
        .update(decrypted)
        .digest('hex');

    // 🔥 ADD THIS CHECK HERE
    if (recalculatedHash !== hash) {
        return res.status(400).send("TAMPERED ❌");
    }

    res.setHeader('Content-Type', 'image/png');
    res.send(decrypted);
});

// ================= LOGOUT =================
app.get('/logout', (req, res) => {
    req.session.destroy(() => res.redirect('/'));
});


// ================= START =================
app.listen(3000, () => console.log("Server running on port 3000"));