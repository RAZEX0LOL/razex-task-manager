import mongoose from "mongoose";

const dbConnection = async (mongodbUri = process.env.MONGODB_URI) => {
  try {
    if (!mongodbUri) {
      throw new Error("MONGODB_URI is not configured");
    }

    await mongoose.connect(mongodbUri);

    console.log("Database Connected");
  } catch (error) {
    console.log("DB Error: " + error);
    throw error;
  }
};

export default dbConnection;
