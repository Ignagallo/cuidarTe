const { Schema, model } = require('mongoose');

const schema = new Schema({ _id: String, version: { type: Number, default: 0 } }, { versionKey: false });

module.exports = model('BloqueoOperacion', schema);
