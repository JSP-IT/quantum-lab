//! Complex numbers of two `f64`, with only the operations the simulator needs.

use std::ops::{Add, Mul, Neg, Sub};

/// A complex number `re + im·i`. `repr(C)`: a slice of them is the interleaved `re, im, re, im, …` `f64` array that
/// the web app reads from the WebAssembly memory.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
#[repr(C)]
pub struct Complex {
    /// The real part.
    pub re: f64,
    /// The imaginary part.
    pub im: f64,
}

impl Complex {
    /// 0.
    pub const ZERO: Complex = Complex::new(0.0, 0.0);
    /// 1.
    pub const ONE: Complex = Complex::new(1.0, 0.0);
    /// The imaginary unit i.
    pub const I: Complex = Complex::new(0.0, 1.0);

    /// `re + im·i`.
    pub const fn new(re: f64, im: f64) -> Self {
        Complex { re, im }
    }

    /// `r·e^(iθ)`.
    pub fn from_polar(r: f64, theta: f64) -> Self {
        Complex::new(r * theta.cos(), r * theta.sin())
    }

    /// The squared magnitude `re² + im²`: the probability of an amplitude.
    pub fn norm_sqr(self) -> f64 {
        self.re * self.re + self.im * self.im
    }

    /// The magnitude `|z|`.
    pub fn abs(self) -> f64 {
        self.re.hypot(self.im)
    }

    /// The phase (argument) in radians, in `(-π, π]`.
    pub fn arg(self) -> f64 {
        self.im.atan2(self.re)
    }

    /// The complex conjugate `re − im·i`.
    pub fn conj(self) -> Self {
        Complex::new(self.re, -self.im)
    }

    /// The largest difference of the real and imaginary parts of two numbers.
    pub fn max_diff(self, other: Complex) -> f64 {
        (self.re - other.re).abs().max((self.im - other.im).abs())
    }
}

impl Add for Complex {
    type Output = Complex;
    fn add(self, rhs: Complex) -> Complex {
        Complex::new(self.re + rhs.re, self.im + rhs.im)
    }
}

impl Sub for Complex {
    type Output = Complex;
    fn sub(self, rhs: Complex) -> Complex {
        Complex::new(self.re - rhs.re, self.im - rhs.im)
    }
}

impl Mul for Complex {
    type Output = Complex;
    fn mul(self, rhs: Complex) -> Complex {
        Complex::new(self.re * rhs.re - self.im * rhs.im, self.re * rhs.im + self.im * rhs.re)
    }
}

impl Mul<f64> for Complex {
    type Output = Complex;
    fn mul(self, rhs: f64) -> Complex {
        Complex::new(self.re * rhs, self.im * rhs)
    }
}

impl Neg for Complex {
    type Output = Complex;
    fn neg(self) -> Complex {
        Complex::new(-self.re, -self.im)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::f64::consts::{FRAC_PI_2, PI};

    #[test]
    fn arithmetic() {
        let a = Complex::new(1.0, 2.0);
        let b = Complex::new(3.0, -1.0);
        assert_eq!(a + b, Complex::new(4.0, 1.0));
        assert_eq!(a - b, Complex::new(-2.0, 3.0));
        assert_eq!(a * b, Complex::new(5.0, 5.0));
        assert_eq!(a * 2.0, Complex::new(2.0, 4.0));
        assert_eq!(-a, Complex::new(-1.0, -2.0));
        assert_eq!(a.conj(), Complex::new(1.0, -2.0));
        assert_eq!(Complex::I * Complex::I, -Complex::ONE);
        assert_eq!(a.norm_sqr(), 5.0);
    }

    #[test]
    fn polar_form() {
        let z = Complex::from_polar(2.0, FRAC_PI_2);
        assert!(z.max_diff(Complex::new(0.0, 2.0)) < 1e-15);
        assert!((z.abs() - 2.0).abs() < 1e-15);
        assert!((z.arg() - FRAC_PI_2).abs() < 1e-15);
        assert!((Complex::new(-1.0, 0.0).arg() - PI).abs() < 1e-15);
    }
}
