import {Router} from 'express';import mongoose from 'mongoose';import Medicine from '../models/Medicine.js';import auth from '../middleware/auth.js';
const router = Router();

// Public QR API — login required nahi
router.get('/public/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid medicine ID' });
    }

    const medicine = await Medicine.findById(req.params.id)
      .select('name expiry mfg batch quantity');

    if (!medicine) {
      return res.status(404).json({ message: 'Medicine not found' });
    }

    res.json({ medicine });
  } catch (error) {
    next(error);
  }
});

router.use(auth);

function valid(body){if(!body.name?.trim())return 'Medicine name is required';if(!body.expiry||Number.isNaN(new Date(body.expiry).getTime()))return 'A valid expiry date is required';if(body.quantity!==undefined&&(!Number.isFinite(Number(body.quantity))||Number(body.quantity)<1))return 'Quantity must be at least 1';return null;}
router.get('/',async(req,res,next)=>{try{const medicines=await Medicine.find({user:req.userId}).sort({expiry:1});res.json({medicines});}catch(e){next(e);}});
router.post('/',async(req,res,next)=>{try{const issue=valid(req.body);if(issue)return res.status(400).json({message:issue});const m = await Medicine.create({
  ...req.body,
  user: req.userId,
  mfg: req.body.mfg ? new Date(req.body.mfg) : null,
  expiry: new Date(req.body.expiry)
});
res.status(201).json({medicine:m});
}
catch(e){next(e);}});
router.put('/:id',async(req,res,next)=>{try{if(!mongoose.isValidObjectId(req.params.id))return res.status(400).json({message:'Invalid medicine ID'});const issue=valid(req.body);if(issue)return res.status(400).json({message:issue});const m=await Medicine.findOneAndUpdate({_id:req.params.id,user:req.userId},{
  ...req.body,
  mfg: req.body.mfg ? new Date(req.body.mfg) : null,
  expiry: new Date(req.body.expiry)
},{new:true,runValidators:true});if(!m)return res.status(404).json({message:'Medicine not found'});res.json({medicine:m});}catch(e){next(e);}});
router.delete('/:id',async(req,res,next)=>{try{if(!mongoose.isValidObjectId(req.params.id))return res.status(400).json({message:'Invalid medicine ID'});const m=await Medicine.findOneAndDelete({_id:req.params.id,user:req.userId});if(!m)return res.status(404).json({message:'Medicine not found'});res.json({message:'Medicine deleted'});}catch(e){next(e);}});export default router;