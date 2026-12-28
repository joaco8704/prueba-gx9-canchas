import { disconnect, dropSnapshot, restore } from "./db";

export default async () => {
  await restore();
  await dropSnapshot();
  disconnect();
};
