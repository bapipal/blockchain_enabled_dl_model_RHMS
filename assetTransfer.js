/*
 * Copyright IBM Corp. All Rights Reserved.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

'use strict';

// Deterministic JSON.stringify()
const stringify = require('json-stringify-deterministic');
const sortKeysRecursive = require('sort-keys-recursive');
const { Contract } = require('fabric-contract-api');
const crypto = require('crypto');

class AssetTransfer extends Contract {




    // async CreatePatient(ctx, patientId, heartRate, prediction, riskScore) {
    async CreatePatient(ctx, patientId, heartRate, prediction, imageHash) {
        const exists = await this.AssetExists(ctx, patientId);
        if (exists) {
            throw new Error(`Patient ${patientId} already exists`);
        }

        // const dataString = `${patientId}${heartRate}${prediction}${riskScore}`;
        const dataString = `${patientId}${heartRate}${prediction}${imageHash}`;

        const hash = crypto
            .createHash('sha256')
            .update(dataString)
            .digest('hex');


        const cid = ctx.clientIdentity;


        const patient = {
            patientId,
            // heartRate: Number(heartRate),
            heartRate: heartRate,
            prediction,
            imageHash,   // 🔥 from Python
            hash,        // 🔥 blockchain integrity
            createdBy: cid.getID(),
            mspId: cid.getMSPID()
        };

        await ctx.stub.putState(
            patientId,
            Buffer.from(stringify(sortKeysRecursive(patient)))
        );

        return JSON.stringify(patient);
    }

    // ReadAsset returns the asset stored in the world state with given id.
    async ReadAsset(ctx, id) {
        const assetJSON = await ctx.stub.getState(id); // get the asset from chaincode state
        if (!assetJSON || assetJSON.length === 0) {
            throw new Error(`The asset ${id} does not exist`);
        }
        return assetJSON.toString();
    }



    async GetPatientById(ctx, patientId) {
        const data = await ctx.stub.getState(patientId);

        if (!data || data.length === 0) {
            throw new Error(`Patient ${patientId} does not exist`);
        }

        const record = JSON.parse(data.toString());

        // 🔥 Recalculate hash
        // const dataString = `${record.patientId}${record.heartRate}${record.prediction}${record.riskScore}`;
        const dataString = `${record.patientId}${record.heartRate}${record.prediction}${record.imageHash}`;

        const recalculatedHash = crypto
            .createHash('sha256')
            .update(dataString)
            .digest('hex');

        if (recalculatedHash !== record.hash) {
            return JSON.stringify({
                alert: "DATA TAMPERED ❌",
                storedHash: record.hash,
                recalculatedHash: recalculatedHash
            });
        }

        return JSON.stringify({
            alert: "DATA SAFE ✅",
            data: record
        });
    }




    async GetPatientHistory(ctx, patientId) {

        const iterator = await ctx.stub.getHistoryForKey(patientId);
        const results = [];

        let result = await iterator.next();

        while (!result.done) {

            const record = {};

            const tx = result.value;

            // 📌 Timestamp
            // record.timestamp = tx.timestamp;

            const seconds = tx.timestamp.seconds.low || tx.timestamp.seconds;
            const date = new Date(seconds * 1000);

            // record.timestamp = date.toLocaleString();
            // record.timestamp = date.toISOString();

            record.timestamp = date.toLocaleString('en-IN', {
                timeZone: 'Asia/Kolkata',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            });

            // 📌 Transaction ID
            record.txId = tx.tx_id;

            // ✅ REAL CREATOR (from blockchain, NOT ctx.clientIdentity)
            // const creator = tx.creator;

            // if (creator) {
            //     record.creator = {
            //         mspId: creator.mspid,
            //         userId: creator.id_bytes.toString()
            //     };
            // } else {
            //     record.creator = "unknown";
            // }

            // 📌 If not deleted
            if (!tx.is_delete) {

                const data = JSON.parse(tx.value.toString('utf8'));

                // 🔐 Stored hash
                const storedHash = data.hash;

                // 🧠 Recalculate hash
                const dataString = `${data.patientId}${data.heartRate}${data.prediction}${data.imageHash}`;

                const recalculatedHash = crypto
                    .createHash('sha256')
                    .update(dataString)
                    .digest('hex');

                // 🚨 Tamper check
                const status = (storedHash === recalculatedHash)
                    ? "SAFE ✅"
                    : "TAMPERED ❌";

                record.data = data;
                record.storedHash = storedHash;
                record.recalculatedHash = recalculatedHash;
                record.status = status;
            }

            results.push(record);
            result = await iterator.next();
        }

        return JSON.stringify(results);
    }



    // async UpdatePatient(ctx, patientId, heartRate, prediction, riskScore) {
    async UpdatePatient(ctx, patientId, heartRate, prediction, imageHash) {

        const exists = await this.AssetExists(ctx, patientId);
        if (!exists) {
            throw new Error(`Patient ${patientId} does not exist`);
        }

        // 🔥 Generate hash inside chaincode
        // const dataString = `${patientId}${heartRate}${prediction}${riskScore}`;
        const dataString = `${patientId}${heartRate}${prediction}${imageHash}`;

        const hash = crypto
            .createHash('sha256')
            .update(dataString)
            .digest('hex');



        const cid = ctx.clientIdentity;


        const updatedPatient = {
            patientId,
            // heartRate: Number(heartRate),
            heartRate: heartRate,
            prediction,
            imageHash,   // 🔥 from Python
            hash,        // 🔥 blockchain integrity
            updatedBy: cid.getID(),
            mspId: cid.getMSPID()
        };

        await ctx.stub.putState(
            patientId,
            Buffer.from(stringify(sortKeysRecursive(updatedPatient)))
        );

        return JSON.stringify(updatedPatient);
    }


}

module.exports = AssetTransfer;
