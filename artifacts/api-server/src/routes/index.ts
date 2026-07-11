import { Router, type IRouter } from "express";
import healthRouter from "./health";
import aiRouter from "./ai";
import authRouter from "./auth";
import businessesRouter from "./businesses";
import requestsRouter from "./requests";
import offersRouter from "./offers";
import jobsRouter from "./jobs";

const router: IRouter = Router();

router.use(healthRouter);
router.use(aiRouter);
router.use(authRouter);
router.use(businessesRouter);
router.use(requestsRouter);
router.use(offersRouter);
router.use(jobsRouter);

export default router;
