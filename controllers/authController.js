const User = require('../models/User');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const sendOTP = require('../utils/sendOTP');

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);
const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

// Generate 6 digit OTP
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

/**
 * @desc Register new Open Connect user
 * @route POST /api/auth/register
 */
const register = async (req, res) => {
  try {
    const { fullName, email, password } = req.body;

    if (!fullName || !fullName.trim()) {
      return res.status(400).json({ message: 'Full name is required!' });
    }
    if (!email || !email.trim()) {
      return res.status(400).json({ message: 'Email address is required!' });
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!emailRegex.test(cleanEmail)) {
      return res.status(400).json({ message: 'Please provide a valid email address!' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long!' });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email: cleanEmail });
    if (existingUser && existingUser.isVerified) {
      return res.status(400).json({ message: 'Email already registered! Please login instead.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const otp = generateOTP();
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Attempt to send OTP email
    const emailSent = await sendOTP(cleanEmail, otp);
    if (!emailSent) {
      console.warn('Warning: Failed to send OTP email or email service unavailable in current environment');
    }

    // If user exists but wasn't verified yet — update details and issue new OTP
    if (existingUser && !existingUser.isVerified) {
      existingUser.fullName = fullName.trim();
      existingUser.password = hashedPassword;
      existingUser.otp = { code: otp, expiresAt: otpExpiresAt };
      await existingUser.save();

      return res.status(200).json({
        success: true,
        message: 'OTP sent to your email!',
        userId: existingUser._id,
      });
    }

    // Save brand new user
    const user = await User.create({
      fullName: fullName.trim(),
      email: cleanEmail,
      password: hashedPassword,
      otp: {
        code: otp,
        expiresAt: otpExpiresAt,
      },
    });

    res.status(201).json({
      success: true,
      message: 'OTP sent to your email!',
      userId: user._id,
    });
  } catch (error) {
    console.error('Error in register:', error);
    res.status(500).json({ message: 'Server error during registration' });
  }
};

/**
 * @desc Verify OTP and complete email verification
 * @route POST /api/auth/verify-otp
 */
const verifyOTP = async (req, res) => {
  try {
    const { userId, otp } = req.body;

    if (!userId || !isValidObjectId(userId)) {
      return res.status(400).json({ message: 'Invalid or missing user ID!' });
    }
    if (!otp) {
      return res.status(400).json({ message: 'OTP is required!' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found!' });
    }

    // If already verified, allow login
    if (user.isVerified) {
      const secret = process.env.JWT_SECRET || 'campusconnect_secret_key_2026_test';
      const token = jwt.sign({ userId: user._id }, secret, { expiresIn: '30d' });
      return res.status(200).json({
        success: true,
        message: 'Email already verified!',
        token,
        user: {
          id: user._id,
          fullName: user.fullName,
          email: user.email,
          isAdmin: user.isAdmin,
          profileComplete: Boolean(user.profile?.age || user.profile?.photos?.length),
        },
      });
    }

    if (!user.otp || !user.otp.code) {
      return res.status(400).json({ message: 'No OTP requested! Please request a new OTP.' });
    }

    if (user.otp.code !== otp.toString().trim()) {
      return res.status(400).json({ message: 'Invalid OTP!' });
    }

    if (user.otp.expiresAt && user.otp.expiresAt < new Date()) {
      return res.status(400).json({ message: 'OTP expired! Please request a new one.' });
    }

    user.isVerified = true;
    user.otp = undefined;
    await user.save();

    const secret = process.env.JWT_SECRET || 'campusconnect_secret_key_2026_test';
    const token = jwt.sign({ userId: user._id }, secret, { expiresIn: '30d' });

    res.status(200).json({
      success: true,
      message: 'Email verified successfully!',
      token,
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        isAdmin: user.isAdmin,
        profileComplete: Boolean(user.profile?.age || user.profile?.photos?.length),
      },
    });
  } catch (error) {
    console.error('Error in verifyOTP:', error);
    res.status(500).json({ message: 'Server error during OTP verification' });
  }
};

/**
 * @desc User login
 * @route POST /api/auth/login
 */
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Please provide both email and password!' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(404).json({ message: 'User not found!' });
    }

    if (!user.isVerified) {
      return res.status(400).json({
        message: 'Please verify your email first!',
        userId: user._id,
        requiresVerification: true,
      });
    }

    if (user.isBlocked) {
      return res.status(403).json({ message: 'Your account has been suspended!' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials!' });
    }

    const secret = process.env.JWT_SECRET || 'campusconnect_secret_key_2026_test';
    const token = jwt.sign({ userId: user._id }, secret, { expiresIn: '30d' });

    user.lastActive = new Date();
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Login successful!',
      token,
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        isAdmin: user.isAdmin,
        profileComplete: Boolean(user.profile?.age || user.profile?.photos?.length),
      },
    });
  } catch (error) {
    console.error('Error in login:', error);
    res.status(500).json({ message: 'Server error during login' });
  }
};

/**
 * @desc Resend OTP
 * @route POST /api/auth/resend-otp
 */
const resendOTP = async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId || !isValidObjectId(userId)) {
      return res.status(400).json({ message: 'Valid user ID is required!' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found!' });
    }

    const otp = generateOTP();
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await sendOTP(user.email, otp);

    user.otp = { code: otp, expiresAt: otpExpiresAt };
    await user.save();

    res.status(200).json({ success: true, message: 'OTP resent successfully!' });
  } catch (error) {
    console.error('Error in resendOTP:', error);
    res.status(500).json({ message: 'Server error resending OTP' });
  }
};

/**
 * @desc Request OTP for password reset (open to any registered email)
 * @route POST /api/auth/forgot-password
 */
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email || !email.trim()) {
      return res.status(400).json({ message: 'Email address is required!' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(404).json({ message: 'No account found with this email!' });
    }

    const otp = generateOTP();
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await sendOTP(cleanEmail, otp);

    user.otp = { code: otp, expiresAt: otpExpiresAt };
    await user.save();

    res.status(200).json({
      success: true,
      message: 'OTP sent to your email for password reset!',
      userId: user._id,
    });
  } catch (error) {
    console.error('Error in forgotPassword:', error);
    res.status(500).json({ message: 'Server error during forgot password request' });
  }
};

/**
 * @desc Verify OTP for password reset
 * @route POST /api/auth/verify-forgot-otp
 */
const verifyForgotOTP = async (req, res) => {
  try {
    const { userId, otp } = req.body;

    if (!userId || !isValidObjectId(userId)) {
      return res.status(400).json({ message: 'Valid user ID is required!' });
    }
    if (!otp) {
      return res.status(400).json({ message: 'OTP is required!' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found!' });
    }

    if (!user.otp || user.otp.code !== otp.toString().trim()) {
      return res.status(400).json({ message: 'Invalid OTP!' });
    }

    if (user.otp.expiresAt && user.otp.expiresAt < new Date()) {
      return res.status(400).json({ message: 'OTP expired! Please request a new one.' });
    }

    // Keep verified state flag so user can reset password
    user.otp = undefined;
    await user.save();

    res.status(200).json({
      success: true,
      message: 'OTP verified! You may now reset your password.',
      userId: user._id,
    });
  } catch (error) {
    console.error('Error in verifyForgotOTP:', error);
    res.status(500).json({ message: 'Server error verifying reset OTP' });
  }
};

/**
 * @desc Reset user password
 * @route POST /api/auth/reset-password
 */
const resetPassword = async (req, res) => {
  try {
    const { userId, newPassword } = req.body;

    if (!userId || !isValidObjectId(userId)) {
      return res.status(400).json({ message: 'Valid user ID is required!' });
    }
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters long!' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found!' });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.status(200).json({ success: true, message: 'Password reset successfully! Please login with your new password.' });
  } catch (error) {
    console.error('Error in resetPassword:', error);
    res.status(500).json({ message: 'Server error resetting password' });
  }
};

module.exports = {
  register,
  verifyOTP,
  login,
  resendOTP,
  forgotPassword,
  verifyForgotOTP,
  resetPassword,
};
