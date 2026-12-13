import { Request, Response, NextFunction } from "express";
import jwt, { JwtPayload } from "jsonwebtoken";

// Extended request type containing authenticated user ID
export interface AuthRequest extends Request {
    userId?: string;
}

// Protect routes using JWT
export const protect = (
    req: Request,
    res: Response,
    next: NextFunction
): void => {
    try {
        // Get Authorization header
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            res.status(401).json({
                success: false,
                message: "Authentication required. Please provide a token."
            });
            return;
        }

        // Extract token
        const token = authHeader.split(" ")[1];

        const jwtSecret = process.env.JWT_SECRET;

        if (!jwtSecret) {
            throw new Error("JWT_SECRET is missing");
        }

        // Verify token
        const decoded = jwt.verify(token, jwtSecret) as JwtPayload & {
            userId: string;
        };

        if (!decoded.userId) {
            res.status(401).json({
                success: false,
                message: "Invalid authentication token"
            });
            return;
        }

        // Attach authenticated user ID to request
        (req as AuthRequest).userId = decoded.userId;

        next();

    } catch (error) {
        res.status(401).json({
            success: false,
            message: "Invalid or expired token"
        });
    }
};